/**
 * Tiered long-form continuity memory.
 *
 * A chapter outline or body stage normally reads every earlier continuity snapshot verbatim. That list grows with the
 * novel, so a chapter 80 prompt carries 79 chapters of status text. This module assembles the same facts in three tiers
 * instead: irreversible contracts that survive every chapter, a verbatim window of the most recent chapters, and a
 * relevance-ranked archive of everything older that fits a fixed character budget. Assembly is host-only and
 * deterministic: it starts no model or tool call and reads supplied snapshot values only.
 */
import { WritingError } from './contracts.ts'

/** One earlier continuity snapshot, reduced to the fields this module reads. */
export interface TieredMemorySnapshot {
  /** Applied chapter this snapshot was copied from. */
  readonly chapterNumber: number
  /** Full character status rows of that chapter. */
  readonly characterStatus: readonly { readonly name: string; readonly status: string }[]
  /** Unresolved foreshadowing and open obligations this chapter carries. */
  readonly unrecoveredForeshadowing: readonly { readonly note: string }[]
  /** Completed plot bridges this chapter closed. */
  readonly usedPlotBridges: readonly { readonly note: string }[]
  /** Explicit hard contracts a caller already knows, kept verbatim ahead of anything derived. */
  readonly contracts?: readonly string[]
  /** Version-26 accumulated recurring place sensory anchors. */
  readonly placeAnchors?: readonly { readonly place: string; readonly sensory: string }[] | undefined
  /** Version-26 accumulated character physical tells, minor facts and already-used flashbacks. */
  readonly characterDetails?: readonly { readonly name: string; readonly detail: string }[] | undefined
}

/** Assembly bounds. Every default keeps the full recent window lean at chapter 50–100+. */
export interface TieredMemoryOptions {
  /** Number of most recent chapters whose full snapshot stays verbatim. Default 3. */
  readonly recentChapters?: number
  /** Strict Unicode code-point budget of the distant archive. Default 1400. */
  readonly maxChars?: number
  /** Current chapter cast used to rank distant milestones. Default: the names in the most recent snapshot. */
  readonly cast?: readonly string[]
  /** Current chapter keywords used to rank distant milestones. */
  readonly keywords?: readonly string[]
}

/** Measured effect of compaction. */
export interface TieredMemoryStats {
  /** Code points of every carried snapshot field, before compaction. */
  readonly rawChars: number
  /** Code points of the rendered brief. */
  readonly compactChars: number
  /** Removed share of full memory, rounded down to four decimals; 0 when there was nothing to compact. */
  readonly savedRatio: number
}

/** Assembled tiers, their compact rendering and its measured effect. */
export interface TieredMemory {
  /** L0: irreversible facts, never evicted and never truncated. */
  readonly l0Contracts: readonly string[]
  /** L1: recent window, verbatim. */
  readonly l1Recent: readonly string[]
  /** L2: older chapters compressed to milestone lines inside the character budget. */
  readonly l2Distant: readonly string[]
  /** One compact brief with only nonempty sections. */
  readonly renderedBrief: string
  readonly stats: TieredMemoryStats
}

/** Default number of recent chapters kept verbatim. */
export const DEFAULT_RECENT_CHAPTERS = 3
/** Default strict character budget of the distant archive. */
export const DEFAULT_ARCHIVE_CHARS = 1400
/** Cap of one compressed archive line, so one long chapter cannot consume the whole archive budget. */
export const MAX_ARCHIVE_LINE_CHARS = 240

/**
 * Host vocabulary of irreversible facts that must survive every chapter. This is a deterministic text classification,
 * not a model judgement: a status that names a death or exit, an identity or cultivation-realm milestone, or an active
 * pledge is carried as a permanent contract.
 */
const HARD_CONTRACT_MARKERS = [
  '死亡', '身亡', '已死', '死去', '战死', '阵亡', '遇害', '殒命', '殉情', '殉职', '离世', '永别', '退出', '退场',
  '身份', '真名', '血脉', '觉醒', '登基', '即位', '封号', '拜师', '掌门', '继承', '突破', '晋升', '筑基', '结丹', '元婴', '化神',
  '誓言', '立誓', '发誓', '承诺', '许诺', '答应', '契约', '盟约', '约定', '欠下',
  'death', 'died', 'dead', 'killed', 'perished', 'exits the story', 'leaves forever',
  'identity', 'realm', 'awakened', 'crowned', 'ascended', 'breakthrough', 'betrothed', 'named heir',
  'vow', 'pledge', 'promise', 'oath', 'sworn', 'contract', 'debt',
]

/** @param text - Any snapshot status or note. @returns Whether the text states an irreversible contract fact. */
export function isHardContract(text: string): boolean {
  const value = text.toLowerCase()
  return HARD_CONTRACT_MARKERS.some(marker => value.includes(marker))
}

/**
 * Assemble tiered continuity memory from earlier snapshots.
 *
 * L0 carries every unresolved foreshadowing note and every status that states a death, exit, identity or realm
 * milestone, or pledge. It is permanent: a contract stated by chapter 1 is rendered at chapter 100 unchanged, and no
 * budget ever evicts it. L1 repeats the most recent `recentChapters` chapters verbatim. L2 compresses every older
 * chapter to one milestone line, orders those lines by how many current cast names and keywords they mention, then
 * keeps only what fits inside `maxChars`. Among equally relevant lines the newer chapter ranks first.
 * @param snapshots - Earlier continuity snapshots; order is irrelevant and a repeated chapter keeps its last value.
 * @param options - Recent-window width, archive budget and current-chapter relevance terms.
 * @returns The three tiers, one compact brief, and their measured sizes.
 */
export function assembleTieredMemory(snapshots: readonly TieredMemorySnapshot[], options: TieredMemoryOptions = {}): TieredMemory {
  const recentChapters = options.recentChapters ?? DEFAULT_RECENT_CHAPTERS
  if (!Number.isSafeInteger(recentChapters) || recentChapters < 1) throw new WritingError('invalid-input', 'recentChapters must be a positive integer')
  const maxChars = options.maxChars ?? DEFAULT_ARCHIVE_CHARS
  if (!Number.isSafeInteger(maxChars) || maxChars < 0) throw new WritingError('invalid-input', 'maxChars must be a nonnegative integer')
  const ordered = orderSnapshots(snapshots)
  const recentStart = Math.max(0, ordered.length - recentChapters)
  const recent = ordered.slice(recentStart)
  const distant = ordered.slice(0, recentStart)
  const l0Contracts = collectContracts(ordered)
  const l1Recent = collectRecent(recent)
  const l2Distant = collectArchive(distant, maxChars, relevanceTerms(options, recent))
  const placeAnchors = collectPlaceAnchors(ordered)
  const characterDetails = collectCharacterDetails(ordered)
  const renderedBrief = renderBrief(l0Contracts, l1Recent, l2Distant, distant, recent, placeAnchors, characterDetails)
  const rawChars = ordered.reduce((sum, snapshot) => sum + snapshotChars(snapshot), 0)
  const compactChars = charCount(renderedBrief)
  const savedRatio = rawChars === 0 ? 0 : Math.max(0, Math.round((1 - compactChars / rawChars) * 10_000) / 10_000)
  return { l0Contracts, l1Recent, l2Distant, renderedBrief, stats: { rawChars, compactChars, savedRatio } }
}

/** @param snapshots - Supplied snapshots. @returns Unique chapters in ascending order; a repeated chapter keeps its last value. */
function orderSnapshots(snapshots: readonly TieredMemorySnapshot[]): TieredMemorySnapshot[] {
  const byChapter = new Map<number, TieredMemorySnapshot>()
  for (const snapshot of snapshots) {
    if (!Number.isSafeInteger(snapshot.chapterNumber) || snapshot.chapterNumber < 1) throw new WritingError('invalid-input', 'Tiered memory snapshots must name a positive chapter number')
    byChapter.set(snapshot.chapterNumber, snapshot)
  }
  return [...byChapter.values()].sort((left, right) => left.chapterNumber - right.chapterNumber)
}

/** @param ordered - Snapshots in chapter order. @returns L0 contract lines, first statement first, without repeats. */
function collectContracts(ordered: readonly TieredMemorySnapshot[]): string[] {
  const lines: string[] = []
  const seen = new Set<string>()
  for (const snapshot of ordered) {
    for (const contract of snapshot.contracts ?? []) {
      const text = contract.trim()
      if (text.length === 0) continue
      pushUnique(lines, seen, `第${snapshot.chapterNumber}章 契约：${text}`)
    }
  }
  for (const snapshot of ordered) {
    for (const character of snapshot.characterStatus) {
      const status = character.status.trim()
      if (status.length === 0 || !isHardContract(`${character.name} ${status}`)) continue
      pushUnique(lines, seen, `第${snapshot.chapterNumber}章 契约：${character.name} — ${status}`)
    }
  }
  for (const snapshot of ordered) {
    for (const note of snapshot.unrecoveredForeshadowing) {
      const text = note.note.trim()
      if (text.length === 0) continue
      pushUnique(lines, seen, `第${snapshot.chapterNumber}章 悬念：${text}`)
    }
  }
  return lines
}

/** @param recent - Recent-window snapshots in chapter order. @returns Every character status, bridge and hook verbatim. */
function collectRecent(recent: readonly TieredMemorySnapshot[]): string[] {
  const lines: string[] = []
  const seen = new Set<string>()
  for (const snapshot of recent) {
    for (const character of snapshot.characterStatus) {
      const status = character.status.trim()
      if (status.length === 0) continue
      pushUnique(lines, seen, `第${snapshot.chapterNumber}章 人物：${character.name} — ${status}`)
    }
    for (const bridge of snapshot.usedPlotBridges) {
      const text = bridge.note.trim()
      if (text.length > 0) pushUnique(lines, seen, `第${snapshot.chapterNumber}章 承接：${text}`)
    }
    for (const note of snapshot.unrecoveredForeshadowing) {
      const text = note.note.trim()
      if (text.length > 0) pushUnique(lines, seen, `第${snapshot.chapterNumber}章 悬念：${text}`)
    }
  }
  return lines
}

/** @param options - Caller bounds. @param recent - Recent snapshots, newest used as the default cast. @returns Relevance terms. */
function relevanceTerms(options: TieredMemoryOptions, recent: readonly TieredMemorySnapshot[]): string[] {
  const cast = options.cast ?? recent.at(-1)?.characterStatus.map(character => character.name) ?? []
  const terms = [...cast, ...(options.keywords ?? [])].flatMap(term => {
    const text = term.trim()
    return text.length === 0 ? [] : [text]
  })
  return [...new Set(terms)]
}

/** One compressed chapter line and the terms it mentions. */
interface ArchiveCandidate { readonly chapterNumber: number; readonly line: string; readonly score: number }

/** @param distant - Snapshots older than the recent window. @param maxChars - Strict code-point budget. @param terms - Current-chapter relevance terms. @returns Milestone lines ranked by relevance and packed inside the budget. */
function collectArchive(distant: readonly TieredMemorySnapshot[], maxChars: number, terms: readonly string[]): string[] {
  const candidates: ArchiveCandidate[] = []
  for (const snapshot of distant) {
    const parts = snapshot.usedPlotBridges.map(bridge => bridge.note.trim()).filter(note => note.length > 0)
    if (parts.length === 0) {
      for (const character of snapshot.characterStatus) {
        const status = character.status.trim()
        if (status.length > 0) parts.push(`${character.name} — ${status}`)
      }
    }
    if (parts.length === 0) continue
    const line = clipLine(`第${snapshot.chapterNumber}章 里程碑：${parts.join('；')}`)
    candidates.push({ chapterNumber: snapshot.chapterNumber, line, score: relevanceScore(line, terms) })
  }
  candidates.sort((left, right) => right.score === left.score ? right.chapterNumber - left.chapterNumber : right.score - left.score)
  const chosen: string[] = []
  let used = 0
  for (const candidate of candidates) {
    const cost = charCount(candidate.line) + (chosen.length === 0 ? 0 : 1)
    if (used + cost > maxChars) continue
    chosen.push(candidate.line)
    used += cost
  }
  return chosen
}

/** @param text - Distant milestone line. @param terms - Current chapter cast names and keywords. @returns How many distinct terms the line mentions. */
function relevanceScore(text: string, terms: readonly string[]): number {
  const value = text.toLowerCase()
  return terms.reduce((score, term) => score + (value.includes(term.toLowerCase()) ? 1 : 0), 0)
}

/** @param line - One archive line. @returns The line clipped to {@link MAX_ARCHIVE_LINE_CHARS} with a trailing ellipsis when shortened. */
function clipLine(line: string): string {
  if (charCount(line) <= MAX_ARCHIVE_LINE_CHARS) return line
  return `${[...line].slice(0, MAX_ARCHIVE_LINE_CHARS - 1).join('').trimEnd()}…`
}

/**
 * Render the three tiers as one prompt-ready brief. Section titles name the chapter range they cover, and empty tiers
 * print no section at all.
 * @param l0Contracts - Permanent contract lines.
 * @param l1Recent - Verbatim recent-window lines.
 * @param l2Distant - Compressed older-chapter lines.
 * @param distant - Distant snapshots, for the archive range.
 * @param recent - Recent snapshots, for the window range.
 * @returns The compact brief, or an empty string when nothing is carried.
 */
/** @param ordered - Snapshots in chapter order. @returns Latest sensory anchor per recurring place. */
function collectPlaceAnchors(ordered: readonly TieredMemorySnapshot[]): string[] {
  const byPlace = new Map<string, string>()
  for (const snapshot of ordered) {
    for (const item of snapshot.placeAnchors ?? []) {
      const place = item.place.trim()
      const sensory = item.sensory.trim()
      if (place.length === 0 || sensory.length === 0) continue
      byPlace.delete(place)
      byPlace.set(place, sensory)
    }
  }
  return [...byPlace.entries()].map(([place, sensory]) => `${place}：${sensory}`)
}

/** @param ordered - Snapshots in chapter order. @returns Latest accumulated character tell/detail/flashback note per person. */
function collectCharacterDetails(ordered: readonly TieredMemorySnapshot[]): string[] {
  const byName = new Map<string, string>()
  for (const snapshot of ordered) {
    for (const item of snapshot.characterDetails ?? []) {
      const name = item.name.trim()
      const detail = item.detail.trim()
      if (name.length === 0 || detail.length === 0) continue
      byName.delete(name)
      byName.set(name, detail)
    }
  }
  return [...byName.entries()].map(([name, detail]) => `${name}：${detail}`)
}

function renderBrief(l0Contracts: readonly string[], l1Recent: readonly string[], l2Distant: readonly string[],
  distant: readonly TieredMemorySnapshot[], recent: readonly TieredMemorySnapshot[],
  placeAnchors: readonly string[] = [], characterDetails: readonly string[] = []): string {
  const sections: string[] = []
  if (l0Contracts.length > 0) sections.push(...section('不可违逆契约', l0Contracts))
  const recentRange = chapterRange(recent)
  const archiveRange = chapterRange(distant)
  if (l1Recent.length > 0 && recentRange !== null) sections.push(...section(`近期承接 第${recentRange}章`, l1Recent))
  if (l2Distant.length > 0 && archiveRange !== null) sections.push(...section(`远景档案 第${archiveRange}章 · 压缩`, l2Distant))
  if (placeAnchors.length > 0) sections.push(...section('场所感官锚点（可呼应变体，勿逐字照搬）', placeAnchors))
  if (characterDetails.length > 0) sections.push(...section('人物细节与已用闪回（保持一致，已用闪回勿重复展开）', characterDetails))
  return sections.join('\n')
}

/** @param title - Section heading. @param lines - Section rows. @returns Heading followed by bullet lines. */
function section(title: string, lines: readonly string[]): string[] {
  return [`【${title}】`, ...lines.map(line => `- ${line}`)]
}

/** @param snapshots - Chapter-ordered snapshots. @returns `first–last` (or one number), or null when empty. */
function chapterRange(snapshots: readonly TieredMemorySnapshot[]): string | null {
  const first = snapshots.at(0)?.chapterNumber
  const last = snapshots.at(-1)?.chapterNumber
  if (first === undefined || last === undefined) return null
  return first === last ? `${first}` : `${first}–${last}`
}

/** @param snapshot - One snapshot. @returns Code points of every field this module can carry. */
function snapshotChars(snapshot: TieredMemorySnapshot): number {
  let chars = 0
  for (const contract of snapshot.contracts ?? []) chars += charCount(contract)
  for (const character of snapshot.characterStatus) chars += charCount(character.name) + charCount(character.status)
  for (const note of snapshot.unrecoveredForeshadowing) chars += charCount(note.note)
  for (const bridge of snapshot.usedPlotBridges) chars += charCount(bridge.note)
  for (const anchor of snapshot.placeAnchors ?? []) chars += charCount(anchor.place) + charCount(anchor.sensory)
  for (const detail of snapshot.characterDetails ?? []) chars += charCount(detail.name) + charCount(detail.detail)
  return chars
}

/** @param target - Lines to extend. @param seen - Lines already carried. @param line - Candidate line. */
function pushUnique(target: string[], seen: Set<string>, line: string): void {
  if (seen.has(line)) return
  seen.add(line)
  target.push(line)
}

/** @param text - Any text. @returns Its Unicode code-point count, matching the host counting rule. */
function charCount(text: string): number {
  return [...text].length
}
