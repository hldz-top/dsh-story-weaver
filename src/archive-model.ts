/** Authoritative, read-only extraction of one novel into a browser archive model. */
import { settingsCatalog } from './settings-catalog.ts'
import { assembleBody, countStoryWords } from './body-text.ts'
import { diagnoseNovelPacing, type NovelDiagnosticsReport } from './platform-diagnostics.ts'
import { StageOutputSchemas } from './stage-output.ts'
import type { Actor, ArtifactId, NovelId } from './contracts.ts'
import type { WritingService } from './service.ts'
import type { ForeshadowPlant } from './plant-ledger.ts'

/** Daytime paper matched to the novel's genre, plus the default DeepSeek whale-blue theme. */
export type ArchiveTheme = 'deepseek' | 'qing' | 'slate' | 'vermilion' | 'amber'

/** One adopted settings dimension, kept in catalog order. */
export interface ArchiveSetting {
  readonly code: string
  readonly title: string
  readonly dependencies: readonly string[]
  readonly markdown: string
  readonly facts: readonly { readonly id: string; readonly statement: string }[]
}

/** One person on the relationship map. */
export interface ArchivePerson {
  readonly id: string
  readonly name: string
  readonly role: string
  readonly state: string
  readonly hero: boolean
}

/** One undirected relationship. `a` and `b` are person ids. */
export interface ArchiveEdge {
  readonly id: string
  readonly a: string
  readonly b: string
  readonly type: string
  readonly state: string
}

/** One structural part of the book outline. `width` is a relative bar weight. */
export interface ArchivePart {
  readonly name: string
  readonly fromChapter: number
  readonly toChapter: number
  readonly events: readonly string[]
  readonly width: number
}

/** One designed plant and the chapter range that pays it off. */
export interface ArchiveForeshadow {
  readonly id: string
  readonly plant: string
  readonly payoff: string
}

/** One obligation the applied chapters have or have not yet fulfilled. */
export interface ArchiveObligation {
  readonly id: string
  readonly type: string
  readonly text: string
  readonly status: 'open' | 'satisfied'
}

/** One style card. Empty lists are omitted by the renderer. */
export interface ArchiveStyleCard {
  readonly title: string
  readonly text: string
}

/** Desire, action, price and change. Absent when the outline did not record them. */
export interface ArchiveDapc {
  readonly desire: string
  readonly action: string
  readonly price: string
  readonly change: string
}

/** One planned scene. Every optional dramatic field falls back to an empty string. */
export interface ArchiveScene {
  readonly id: string
  readonly purpose: string
  readonly action: string
  readonly obligationIds: readonly string[]
  readonly cast: readonly string[]
  readonly pov: string
  readonly misread: string
  readonly pressure: string
  readonly turn: string
  readonly valueShift: string
  /** Version-23 planned payoff and opponent/witness reaction. Empty when the outline did not record one. */
  readonly payoff: string
  /** Version-26 optional concise place & sensory cue anchor. Omitted when absent. */
  readonly atmosphere?: string
  /** Version-26 optional one-line protagonist interior beat. Omitted when absent. */
  readonly innerBeat?: string
}

/**
 * Version-24 market hook card. Every field is optional; an outline written before that prompt omits the whole card.
 */
/** Version-25 story-gene anchors. Omitted entirely when the outline did not record any of them. */
export interface ArchiveStoryGenes {
  readonly emotionTags?: readonly string[]
  readonly keywordPool?: readonly string[]
  readonly ultimateHook?: string
}

/** One version-25 golden-opening candidate. */
export interface ArchiveOpeningOption {
  readonly style: string
  readonly preview: string
}

export interface ArchiveBookOutlinePitch {
  readonly titleOptions?: readonly string[]
  readonly oneLineHook?: string
  readonly cheatExamples?: readonly string[]
  readonly coreRelationLock?: string
  readonly mustSeeScenes?: readonly string[]
  /** Version-25 story genes. Omitted when the outline did not record any. */
  readonly storyGenes?: ArchiveStoryGenes
  /** Version-25 golden openings. Omitted when the outline did not record any. */
  readonly openingOptions?: readonly ArchiveOpeningOption[]
}

/** Applied book outline, or null when that stage has not been adopted. */
export interface ArchiveBookOutline {
  readonly revision: number
  readonly synopsis: string
  readonly ending: string
  readonly chapterCount: number
  readonly targetWords: number | null
  readonly minWords: number | null
  readonly maxWords: number | null
  readonly parts: readonly ArchivePart[]
  readonly goals: readonly string[]
  readonly arcs: readonly { readonly character: string; readonly development: string }[]
  readonly foreshadows: readonly ArchiveForeshadow[]
  readonly obligations: readonly ArchiveObligation[]
  readonly styleDirectives: readonly ArchiveStyleCard[]
  readonly avoidList: readonly string[]
  /** Version-24 market hook card. Omitted when the outline did not record one. */
  readonly pitch?: ArchiveBookOutlinePitch
}

/** One adopted chapter outline. Optional dramatic blocks are null when the schema did not carry them. */
export interface ArchiveChapterOutline {
  readonly chapterNumber: number
  readonly revision: number
  readonly title: string
  readonly purpose: string
  readonly openingState: string
  readonly closingState: string
  readonly targetWords: number | null
  readonly hook: string
  readonly hookType: string
  readonly throughLine: string
  readonly constraints: readonly string[]
  readonly obligations: readonly { readonly id: string; readonly description: string }[]
  readonly stateNotes: readonly string[]
  readonly scenes: readonly ArchiveScene[]
  readonly dapc: ArchiveDapc | null
  readonly emotion: string
  readonly conflicts: readonly { readonly sceneId: string; readonly text: string }[]
  readonly openingMission: string
  readonly interactions: string
}

/** One plant touched by an applied chapter. */
export interface ArchivePlant {
  readonly id: string
  readonly text: string
  readonly kind: 'plant' | 'advance' | 'payoff'
}

/** One applied chapter, with the outline summary used by the side-by-side control. */
export interface ArchiveChapter {
  readonly chapterNumber: number
  readonly title: string
  readonly wordCount: number
  readonly minChapterWords: number
  readonly maxChapterWords: number
  readonly targetWords: number | null
  readonly timeline: readonly string[]
  readonly plants: readonly ArchivePlant[]
  readonly characters: readonly { readonly name: string; readonly role: string; readonly state: string }[]
  readonly clues: readonly string[]
  readonly outlineSummary: string
  readonly scenes: readonly { readonly id: string; readonly paragraphs: readonly string[] }[]
  readonly repairCount: number
}

/** Counts shown in the archive header. Missing stages contribute zero. */
export interface ArchiveStats {
  readonly settingCount: number
  readonly chapterCount: number
  readonly partCount: number
  readonly foreshadowTotal: number
  readonly foreshadowOpen: number
  readonly appliedChapterCount: number
  readonly publishedWords: number
}

/** The complete value rendered into one self-contained HTML archive. */
export interface NovelArchiveModel {
  /** Internal identity only: the renderer never prints it, so no archive page shows a stored 36-character UUID. */
  readonly novelId: string
  readonly title: string
  readonly synopsis: string
  readonly genreTheme: ArchiveTheme
  readonly modelLabel: string
  readonly updatedAt: string
  readonly stats: ArchiveStats
  readonly settings: readonly ArchiveSetting[]
  readonly relationships: {
    readonly source: string
    readonly nodes: readonly ArchivePerson[]
    readonly edges: readonly ArchiveEdge[]
  }
  readonly bookOutline: ArchiveBookOutline | null
  readonly chapterOutlines: readonly ArchiveChapterOutline[]
  readonly chapters: readonly ArchiveChapter[]
  /** Zero-token pacing report over the applied chapters. Null only when no chapter has been published. */
  readonly diagnostics: NovelDiagnosticsReport | null
}

/** Loose settings row accepted by the pure assembler. */
export interface ArchiveSettingInput {
  readonly code: string
  readonly title?: string
  readonly dependencies?: readonly string[]
  readonly markdown?: string
  readonly facts?: readonly { readonly id?: string; readonly statement?: string }[]
}

/** Loose book outline accepted by the pure assembler. Unknown sections stay empty. */
export interface ArchiveBookOutlineInput {
  readonly revision?: number
  readonly contentMarkdown?: string
  readonly ending?: string
  readonly characterArcs?: readonly { readonly character?: string; readonly development?: string }[]
  readonly chapters?: readonly {
    readonly chapterNumber?: number
    readonly title?: string
    readonly purpose?: string
    readonly targetWords?: number
    readonly obligations?: readonly { readonly id?: string; readonly description?: string }[]
  }[]
  readonly parts?: readonly Partial<ArchivePart>[]
  readonly goals?: readonly string[]
  readonly foreshadows?: readonly Partial<ArchiveForeshadow>[]
  readonly styleDirectives?: readonly Partial<ArchiveStyleCard>[]
  readonly avoidList?: readonly string[]
  readonly targetWords?: number
  readonly minWords?: number
  readonly maxWords?: number
  /** Version-24 market hook card. Omitted when the stored outline has none. */
  readonly pitch?: ArchiveBookOutlinePitch
}

/** Loose chapter outline, including optional dramatic blocks the frozen schemas omit. */
export interface ArchiveChapterOutlineInput {
  readonly chapterNumber?: number
  readonly revision?: number
  readonly title?: string
  readonly purpose?: string
  readonly openingState?: string
  readonly closingState?: string
  readonly targetWords?: number | null
  readonly hook?: string
  readonly hookType?: string
  readonly throughLine?: string
  readonly constraints?: readonly string[]
  readonly obligations?: readonly { readonly id?: string; readonly description?: string }[]
  readonly stateNotes?: readonly string[]
  readonly scenes?: readonly Partial<ArchiveScene>[]
  readonly dapc?: Partial<ArchiveDapc> | null
  readonly emotion?: string
  readonly conflicts?: readonly { readonly sceneId?: string; readonly text?: string }[]
  readonly openingMission?: string
  readonly interactions?: string
}

/** Loose applied chapter. Prose may arrive pre-assembled or as validated body JSON text. */
export interface ArchiveChapterInput {
  readonly chapterNumber?: number
  readonly title?: string
  readonly wordCount?: number
  readonly minChapterWords?: number
  readonly maxChapterWords?: number
  readonly targetWords?: number | null
  readonly timeline?: readonly string[]
  readonly plants?: readonly Partial<ArchivePlant>[]
  readonly characters?: readonly { readonly name?: string; readonly role?: string; readonly state?: string }[]
  readonly clues?: readonly string[]
  readonly outlineSummary?: string
  readonly scenes?: readonly { readonly id?: string; readonly text?: string; readonly paragraphs?: readonly string[] }[]
  readonly repairCount?: number
  /** Validated body JSON. Ignored when `scenes` is already present. */
  readonly bodyText?: string
  /** Validated continuity JSON. Ignored when timeline, plants or characters are already present. */
  readonly continuityText?: string
  /** Validated continuity-snapshot JSON. Used for clues and relationship fallback. */
  readonly snapshotText?: string
}

/** Pure assembly input. Every stage is optional. */
export interface ArchiveAssemblyInput {
  readonly novelId: string
  readonly title: string
  readonly briefText?: string
  readonly modelLabel?: string
  readonly updatedAt?: string
  readonly settings?: readonly ArchiveSettingInput[]
  readonly relationships?: { readonly source?: string; readonly nodes?: readonly Partial<ArchivePerson>[]; readonly edges?: readonly Partial<ArchiveEdge>[] }
  readonly bookOutline?: ArchiveBookOutlineInput | null
  readonly chapterOutlines?: readonly ArchiveChapterOutlineInput[]
  readonly chapters?: readonly ArchiveChapterInput[]
  /** Obligation ids already fulfilled by applied continuity. */
  readonly satisfiedObligationIds?: readonly string[]
}

/** Options captured when a run publishes the archive. */
export interface ArchiveModelOptions {
  readonly runId?: string
  readonly modelLabel?: string
  readonly updatedAt?: string
}

const themeRules: readonly { readonly theme: ArchiveTheme; readonly pattern: RegExp }[] = [
  { theme: 'qing', pattern: /医|青囊|仙侠|武侠|古风|修真|江湖|门派|侠/u },
  { theme: 'vermilion', pattern: /古言|权谋|历史|宫廷|朝堂|宅斗|王府/u },
  { theme: 'amber', pattern: /奇幻|异世|冒险|魔法|西幻/u },
  { theme: 'slate', pattern: /都市|商战|悬疑|科幻|推理|现代|公司/u },
]

/**
 * Pick a paper palette from the title, brief and settings. Medical and wuxia cues outrank a coincidental 都市.
 * @param texts - Title, synopsis and early settings, in priority order.
 * @returns The matched palette, or qing when nothing is recognizable.
 */
export function detectArchiveTheme(texts: readonly string[]): ArchiveTheme {
  const haystack = texts.join('\n')
  return themeRules.find(rule => rule.pattern.test(haystack))?.theme ?? 'qing'
}

/** Section labels that announce the one-sentence story inside a creative brief. */
const heroStoryLabels = ['一句话故事', '一句话梗概', '一句话简介', '一句话卖点', '故事梗概', '核心梗概', '故事简介'] as const

/** Each label's accepted spellings: bracket tag, heading, bold label or inline `label：`. */
const heroStoryDetectors = heroStoryLabels.map(label => [
  new RegExp(`【[^\\S\\n]*${label}[^\\S\\n]*】`, 'u'),
  new RegExp(`(?:^|\\n)[^\\S\\n]*#{1,6}[^\\S\\n]*${label}[^\\S\\n]*(?=[:：]|\\n|$)`, 'u'),
  new RegExp(`\\*\\*${label}\\*\\*[^\\S\\n]*[:：]?`, 'u'),
  new RegExp(`${label}[^\\S\\n]*[:：]`, 'u'),
])

/** Metadata-only sections that must not become the Hero lead. */
const heroMetadataLabels = new Set(['书名', '类型与基调', '类型', '基调', '题材', '类型基调', '题材基调'])

/**
 * Pick the Hero card's one-line lead out of a creative brief.
 * An explicit 一句话故事 section wins over raw prose; otherwise the earliest non-metadata prose is cut on a sentence
 * boundary so a 720-character structured brief never becomes a wall of text in the Hero.
 * @param bookSynopsis - Adopted book-outline synopsis, used when the brief has no explicit hook.
 * @param briefText - Raw creative brief, which may carry 【书名】/【类型与基调】/【一句话故事】 sections.
 * @param mainLineMarkdown - Main-line setting markdown used when the first two are empty.
 * @returns An intact hook up to 220 characters, otherwise a sentence-bounded lead of at most 181 characters.
 */
export function extractHeroSynopsis(bookSynopsis: string | undefined, briefText: string | undefined, mainLineMarkdown: string | undefined): string {
  for (const source of [briefText, bookSynopsis, mainLineMarkdown]) {
    const explicit = labeledHeroSection(source)
    // A real 1–2 sentence hook stays whole; only a runaway section needs the sentence-aware cap.
    if (explicit.length > 0) return [...explicit].length <= 220 ? explicit : condenseHook(explicit, 200)
  }
  return condenseHook(heroCandidate(firstText(bookSynopsis, briefText, mainLineMarkdown)), 180)
}

/** @returns The text after the best matching 一句话故事 label, or an empty string when the source has none. */
function labeledHeroSection(text: string | undefined): string {
  const source = text?.trim() ?? ''
  if (source.length === 0) return ''
  for (const forms of heroStoryDetectors) {
    const starts = forms.flatMap(form => {
      const match = form.exec(source)
      return match === null ? [] : [{ index: match.index, end: match.index + match[0].length }]
    }).sort((left, right) => left.index - right.index)
    const first = starts[0]
    if (first === undefined) continue
    const section = sectionContent(source, first.end)
    if (section.length > 0) return section
  }
  return ''
}

/**
 * Read one labeled section up to the next section marker.
 * @param text - Whole source text.
 * @param start - Index where the section body begins.
 * @returns The body with leading colons and whitespace removed and inner whitespace collapsed.
 */
function sectionContent(text: string, start: number): string {
  // Skip the label's colon and any blank line right after a heading so the body itself is what gets measured.
  const rest = text.slice(start).replace(/^[\s:：]+/u, '')
  const stops = [
    rest.search(/【[^】\n]*】/u),
    rest.search(/(?:^|\n)[^\S\n]*#{1,6}[^\S\n]/u),
    rest.search(/\n[^\S\n]*\n/u),
  ].filter(index => index >= 0)
  const end = stops.length === 0 ? rest.length : Math.min(...stops)
  return rest.slice(0, end).replace(/\s+/gu, ' ').trim()
}

/**
 * Remove the leading brief scaffolding that used to leak into the Hero card.
 * Drops Markdown title headings, leading 【书名】/【类型与基调】 metadata sections, and a leftover section tag.
 * @param text - Raw brief or synopsis.
 * @returns The first story-bearing prose the Hero may show.
 */
function heroCandidate(text: string): string {
  let rest = text.trim()
  for (let pass = 0; pass < 4; pass += 1) {
    const heading = /^#{1,6}[^\S\n]*([^\n]*?)[^\S\n]*(?:\n|$)/u.exec(rest)
    if (heading === null) break
    const body = rest.slice(heading[0].length)
    const label = heading[1]!.replace(/[:：][^\S\n]*$/u, '').trim()
    // A metadata heading behaves like a 【类型与基调】 section: skip it only when a real section follows.
    const next = heroMetadataLabels.has(label) ? body.search(/(?:^|\n)[^\S\n]*#{1,6}[^\S\n]|【[^】\n]{1,12}】/u) : -1
    rest = (next < 0 ? body : body.slice(next)).trim()
  }
  for (let pass = 0; pass < 4; pass += 1) {
    const tag = /^【([^】\n]{1,8})】/u.exec(rest)
    // Keep a trailing metadata section: with no following section it is the only content left.
    const next = tag === null ? -1 : rest.slice(tag[0].length).search(/【[^】\n]{1,12}】/u)
    if (tag === null || !heroMetadataLabels.has(tag[1]!.trim()) || next < 0) break
    rest = rest.slice(tag[0].length + next).trim()
  }
  const leading = /^【[^】\n]{1,12}】/u.exec(rest)
  if (leading !== null) rest = sectionContent(rest, leading[0].length)
  return rest
    .replace(/^#{1,6}[^\S\n]*[^\n]*$/gmu, ' ')
    .replace(/\*\*/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
}

/**
 * Flat-cap a hook without cutting a clause in half.
 * @param text - Candidate prose, already stripped of section scaffolding.
 * @param max - Hard ceiling in characters.
 * @returns The text when it fits; otherwise the last sentence ending between 40 and max characters, else a clip.
 */
function condenseHook(text: string, max: number): string {
  const flat = text.replace(/\s+/gu, ' ').trim()
  if ([...flat].length <= max) return flat
  let best = ''
  for (const match of flat.matchAll(/[。！？]+|[.!?](?=\s)/gu)) {
    const sentence = flat.slice(0, (match.index ?? 0) + match[0].length).trim()
    const length = [...sentence].length
    if (length < 40) continue
    if (length > max) break
    best = sentence
  }
  return best.length > 0 ? best : clip(flat, max)
}

/**
 * Assemble a complete archive model from already-read structures.
 * Missing stages become empty collections. This function does not touch storage and does not throw on absent fields.
 * @param input - Novel metadata plus whatever stages have been adopted.
 * @returns A model the HTML renderer can draw without further lookups.
 */
export function assembleNovelArchive(input: ArchiveAssemblyInput): NovelArchiveModel {
  const title = clean(input.title) || '未命名小说'
  const settings = normalizeSettings(input.settings ?? [])
  const outlines = normalizeOutlines(input.chapterOutlines ?? [])
  const satisfied = new Set(input.satisfiedObligationIds ?? [])
  const book = input.bookOutline == null ? null : normalizeBook(input.bookOutline, satisfied)
  const chapters = normalizeChapters(input.chapters ?? [], outlines)
  const themeBasis = firstText(book?.synopsis, input.briefText, settings.find(item => item.code === 'g2')?.markdown)
  const relationships = normalizeRelationships(input.relationships, settings, chapters)
  const foreshadows = book?.obligations ?? []
  const publishedWords = chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0)
  const updatedAt = clean(input.updatedAt) || new Date().toISOString().slice(0, 10)
  return {
    novelId: input.novelId,
    title,
    synopsis: extractHeroSynopsis(book?.synopsis, input.briefText, settings.find(item => item.code === 'g2')?.markdown),
    genreTheme: detectArchiveTheme([title, themeBasis, settings.find(item => item.code === 'a1')?.markdown ?? '']),
    modelLabel: clean(input.modelLabel) || '写作管线',
    updatedAt,
    stats: {
      settingCount: settings.length,
      chapterCount: book?.chapterCount ?? Math.max(0, ...chapters.map(chapter => chapter.chapterNumber), ...outlines.map(item => item.chapterNumber), 0),
      partCount: book?.parts.length ?? 0,
      foreshadowTotal: foreshadows.length,
      foreshadowOpen: foreshadows.filter(item => item.status === 'open').length,
      appliedChapterCount: chapters.length,
      publishedWords,
    },
    settings,
    relationships,
    bookOutline: book,
    chapterOutlines: outlines,
    chapters,
    // Pure local statistics: the same chapters always produce the same report, and no model call is made.
    diagnostics: chapters.length === 0 ? null : diagnoseNovelPacing(chapters.map(chapter => ({
      chapterNumber: chapter.chapterNumber,
      title: chapter.title,
      paragraphs: chapter.scenes.flatMap(scene => scene.paragraphs),
    }))),
  }
}

/**
 * Read the adopted novel, settings, outline and chapters, then assemble the archive model.
 * A novel that stopped after settings, or after the outline and chapter 1, still returns a model.
 * @param service - Writing authority for this process.
 * @param actor - Workspace that owns the novel.
 * @param novelId - Exact novel.
 * @param options - Optional run label and clock override. They never change stored artifacts.
 * @returns The archive model. Missing stages are empty.
 */
export function buildNovelArchiveModel(service: WritingService, actor: Actor, novelId: NovelId, options: ArchiveModelOptions = {}): NovelArchiveModel {
  const novel = service.getNovel(actor, novelId)
  const brief = readArtifactText(service, actor, novelId, novel.brief.id)
  const manuscript = service.getManuscript(actor, novelId)
  const settings = readSettings(service, actor, novelId, manuscript)
  const bookHead = manuscript.heads.find(item => item.target.kind === 'book-outline')
  const bookText = bookHead === undefined ? undefined : readArtifactText(service, actor, novelId, bookHead.artifact.id)
  const outlineHeads = manuscript.heads.filter(item => item.target.kind === 'chapter-outline')
  const chapterOutlines = outlineHeads.flatMap(head => {
    const text = readArtifactText(service, actor, novelId, head.artifact.id)
    const parsed = text === undefined ? undefined : parseOutline(text, head.artifact.revision)
    return parsed === undefined ? [] : [parsed]
  })
  const satisfied = new Set<string>()
  const chapters = manuscript.appliedChapters.flatMap(chapter => {
    const bodyText = readArtifactText(service, actor, novelId, chapter.body.id)
    const continuityText = readArtifactText(service, actor, novelId, chapter.continuity.id)
    const snapshotText = chapter.snapshot == null ? undefined : readArtifactText(service, actor, novelId, chapter.snapshot.id)
    for (const id of fulfilledIds(continuityText)) satisfied.add(id)
    const repairCount = Math.max(0, manuscript.history.filter(item => item.target.kind === 'body' && item.target.chapterNumber === chapter.chapterNumber).length - 1)
    return [{
      chapterNumber: chapter.chapterNumber,
      wordCount: chapter.wordCount,
      minChapterWords: chapter.wordBounds.minChapterWords,
      maxChapterWords: chapter.wordBounds.maxChapterWords,
      repairCount,
      ...(bodyText === undefined ? {} : { bodyText }),
      ...(continuityText === undefined ? {} : { continuityText }),
      ...(snapshotText === undefined ? {} : { snapshotText }),
    }]
  })
  return assembleNovelArchive({
    novelId,
    title: novel.title,
    ...(brief === undefined ? {} : { briefText: brief }),
    ...(options.modelLabel === undefined ? {} : { modelLabel: options.modelLabel }),
    ...(options.updatedAt === undefined ? {} : { updatedAt: options.updatedAt }),
    settings,
    ...(bookText === undefined ? { bookOutline: null } : { bookOutline: parseBook(bookText, bookHead?.artifact.revision ?? 1) }),
    chapterOutlines,
    chapters,
    satisfiedObligationIds: [...satisfied],
  })
}

function readSettings(service: WritingService, actor: Actor, novelId: NovelId, manuscript: ReturnType<WritingService['getManuscript']>): ArchiveSettingInput[] {
  const applied = service.getSettings(actor, novelId).applied
  if (applied.length > 0) {
    return applied.flatMap(item => {
      const text = readArtifactText(service, actor, novelId, item.artifact.id)
      return text === undefined ? [] : [parseSetting(item.dimensionCode, text)]
    })
  }
  const head = manuscript.heads.find(item => item.target.kind === 'settings')
  if (head === undefined) return []
  const text = readArtifactText(service, actor, novelId, head.artifact.id)
  if (text === undefined) return []
  const parsed = readJson(text)
  const dimensions = asArray(asRecord(parsed)?.dimensions)
  return dimensions.flatMap(item => {
    const record = asRecord(item)
    const code = asText(record?.dimensionCode)
    return code === undefined ? [] : [parseSetting(code, JSON.stringify(item))]
  })
}

function parseSetting(code: string, text: string): ArchiveSettingInput {
  const parsed = StageOutputSchemas.settings.safeParse(readJson(text))
  if (!parsed.success) {
    const record = asRecord(readJson(text))
    return { code, markdown: asText(record?.contentMarkdown) ?? asText(record?.markdown) ?? '', facts: readFacts(record?.facts) }
  }
  return { code: parsed.data.dimensionCode, markdown: parsed.data.contentMarkdown, facts: parsed.data.facts }
}

function parseBook(text: string, revision: number): ArchiveBookOutlineInput {
  const value = readJson(text)
  const parsed = StageOutputSchemas['book-outline'].safeParse(value)
  if (parsed.success) {
    const pitch = readPitch(parsed.data.pitch)
    return {
      revision,
      contentMarkdown: parsed.data.contentMarkdown,
      ending: parsed.data.ending,
      characterArcs: parsed.data.characterArcs,
      chapters: parsed.data.chapters.map(chapter => ({
        chapterNumber: chapter.chapterNumber, title: chapter.title, purpose: chapter.purpose, obligations: chapter.obligations,
        ...(chapter.targetWords === undefined ? {} : { targetWords: chapter.targetWords }),
      })),
      ...styleFromMarkdown(parsed.data.contentMarkdown),
      ...(pitch === undefined ? {} : { pitch }),
    }
  }
  const record = asRecord(value)
  const pitch = readPitch(record?.pitch)
  return {
    revision,
    contentMarkdown: asText(record?.contentMarkdown) ?? '',
    ending: asText(record?.ending) ?? '',
    characterArcs: asArray(record?.characterArcs).flatMap(item => {
      const row = asRecord(item)
      const character = asText(row?.character)
      const development = asText(row?.development)
      return character === undefined || development === undefined ? [] : [{ character, development }]
    }),
    chapters: asArray(record?.chapters).flatMap(item => {
      const row = asRecord(item)
      const chapterNumber = asInt(row?.chapterNumber)
      if (chapterNumber === undefined) return []
      const targetWords = asInt(row?.targetWords)
      return [{ chapterNumber, title: asText(row?.title) ?? `第 ${chapterNumber} 章`, purpose: asText(row?.purpose) ?? '', ...(targetWords === undefined ? {} : { targetWords }), obligations: readObligations(row?.obligations) }]
    }),
    ...styleFromMarkdown(asText(record?.contentMarkdown) ?? ''),
    ...(pitch === undefined ? {} : { pitch }),
  }
}

function parseOutline(text: string, revision: number): ArchiveChapterOutlineInput | undefined {
  const value = readJson(text)
  const parsed = StageOutputSchemas['chapter-outline'].safeParse(value)
  const record = asRecord(value)
  if (!parsed.success && record === undefined) return undefined
  const data = parsed.success ? parsed.data : undefined
  const chapterNumber = data?.chapterNumber ?? asInt(record?.chapterNumber)
  if (chapterNumber === undefined) return undefined
  const notes = data?.stateNotes ?? asArray(record?.stateNotes).flatMap(item => asText(item) === undefined ? [] : [asText(item)!])
  const scenes = data?.scenes ?? asArray(record?.scenes).flatMap(readScene)
  return {
    chapterNumber,
    revision,
    title: data?.title ?? asText(record?.title) ?? `第 ${chapterNumber} 章`,
    purpose: data?.throughLine ?? asText(record?.throughLine) ?? asText(record?.purpose) ?? '',
    openingState: notes[0] ?? '',
    closingState: notes.length > 1 ? notes[notes.length - 1]! : '',
    targetWords: data?.targetWords ?? asInt(record?.targetWords) ?? null,
    hook: data?.cliffhanger ?? asText(record?.cliffhanger) ?? asText(record?.hook) ?? '',
    hookType: data?.hookType ?? asText(record?.hookType) ?? '',
    throughLine: data?.throughLine ?? asText(record?.throughLine) ?? '',
    constraints: data?.constraints ?? asArray(record?.constraints).flatMap(item => asText(item) === undefined ? [] : [asText(item)!]),
    obligations: (data?.obligations ?? readObligations(record?.obligations)).map(item => ({ id: item.id, description: item.description })),
    stateNotes: notes,
    scenes: scenes.map(scene => ({
      id: scene.id, purpose: scene.purpose, action: scene.action, obligationIds: scene.obligationIds,
      cast: scene.cast ?? [], pov: scene.pov ?? '', misread: scene.misread ?? '',
      pressure: scene.pressure ?? '', turn: scene.turn ?? '', valueShift: scene.valueShift ?? '',
      payoff: scene.payoff ?? '',
      ...(scene.atmosphere === undefined ? {} : { atmosphere: scene.atmosphere }),
      ...(scene.innerBeat === undefined ? {} : { innerBeat: scene.innerBeat }),
    })),
    dapc: readDapc(record?.dapc ?? record?.DAPC),
    emotion: asText(record?.emotion) ?? asText(record?.emotionalMotive) ?? '',
    conflicts: asArray(record?.conflicts).flatMap(item => {
      const row = asRecord(item)
      const textValue = asText(row?.text) ?? asText(item)
      return textValue === undefined ? [] : [{ sceneId: asText(row?.sceneId) ?? '', text: textValue }]
    }),
    openingMission: asText(record?.openingMission) ?? '',
    interactions: asText(record?.interactions) ?? '',
  }
}

function fulfilledIds(text: string | undefined): string[] {
  if (text === undefined) return []
  const parsed = StageOutputSchemas.continuity.safeParse(readJson(text))
  if (!parsed.success) return []
  return parsed.data.obligations.filter(item => item.status === 'fulfilled').map(item => item.id)
}

function readArtifactText(service: WritingService, actor: Actor, novelId: NovelId, artifactId: ArtifactId): string | undefined {
  try {
    return service.getArtifact(actor, { novelId, artifactId }).text
  } catch {
    return undefined
  }
}

function normalizeSettings(rows: readonly ArchiveSettingInput[]): ArchiveSetting[] {
  const byCode = new Map<string, ArchiveSetting>()
  for (const row of rows) {
    const code = clean(row.code)
    if (code.length === 0) continue
    const catalog = settingsCatalog.find(item => item.code === code)
    const facts = (row.facts ?? []).flatMap(fact => {
      const statement = clean(fact.statement)
      return statement.length === 0 ? [] : [{ id: clean(fact.id) || `fact-${byCode.size + 1}`, statement }]
    })
    byCode.set(code, {
      code,
      title: clean(row.title) || catalog?.name || code,
      dependencies: row.dependencies ?? catalog?.dependsOn ?? [],
      markdown: row.markdown ?? '',
      facts,
    })
  }
  const order = new Map(settingsCatalog.map((item, index) => [item.code, index]))
  return [...byCode.values()].sort((left, right) => (order.get(left.code) ?? 10_000) - (order.get(right.code) ?? 10_000) || left.code.localeCompare(right.code))
}

function normalizeBook(input: ArchiveBookOutlineInput, satisfied: ReadonlySet<string>): ArchiveBookOutline {
  const chapters = (input.chapters ?? []).flatMap(chapter => {
    const chapterNumber = asInt(chapter.chapterNumber)
    if (chapterNumber === undefined) return []
    return [{
      chapterNumber,
      title: clean(chapter.title) || `第 ${chapterNumber} 章`,
      purpose: clean(chapter.purpose),
      ...(asInt(chapter.targetWords) === undefined ? {} : { targetWords: asInt(chapter.targetWords) }),
      obligations: (chapter.obligations ?? []).flatMap(item => {
        const description = clean(item.description)
        return description.length === 0 ? [] : [{ id: clean(item.id) || description, description }]
      }),
    }]
  }).sort((left, right) => left.chapterNumber - right.chapterNumber)
  const markdown = input.contentMarkdown ?? ''
  const parsed = styleFromMarkdown(markdown)
  const parts = normalizeParts(input.parts, chapters)
  const foreshadows = normalizeForeshadows(input.foreshadows, parsed.foreshadows)
  const obligations = obligationsOf(chapters, foreshadows, satisfied)
  const goals = (input.goals ?? parsed.goals).map(clean).filter(item => item.length > 0)
  const arcs = (input.characterArcs ?? []).flatMap(item => {
    const character = clean(item.character)
    const development = clean(item.development)
    return character.length === 0 || development.length === 0 ? [] : [{ character, development }]
  })
  const pitch = readPitch(input.pitch)
  return {
    revision: asInt(input.revision) ?? 1,
    synopsis: firstParagraph(markdown),
    ending: clean(input.ending),
    chapterCount: chapters.length,
    targetWords: asInt(input.targetWords) ?? chapters.find(chapter => chapter.targetWords !== undefined)?.targetWords ?? null,
    minWords: asInt(input.minWords) ?? null,
    maxWords: asInt(input.maxWords) ?? null,
    parts,
    goals,
    arcs,
    foreshadows,
    obligations,
    styleDirectives: normalizeCards(input.styleDirectives, parsed.styleDirectives),
    avoidList: (input.avoidList ?? parsed.avoidList).map(clean).filter(item => item.length > 0),
    ...(pitch === undefined ? {} : { pitch }),
  }
}

function normalizeOutlines(rows: readonly ArchiveChapterOutlineInput[]): ArchiveChapterOutline[] {
  const byChapter = new Map<number, ArchiveChapterOutline>()
  for (const row of rows) {
    const chapterNumber = asInt(row.chapterNumber)
    if (chapterNumber === undefined) continue
    const notes = (row.stateNotes ?? []).map(clean).filter(item => item.length > 0)
    const dapc = row.dapc == null ? null : compactDapc(row.dapc)
    byChapter.set(chapterNumber, {
      chapterNumber,
      revision: asInt(row.revision) ?? 1,
      title: clean(row.title) || `第 ${chapterNumber} 章`,
      purpose: clean(row.purpose) || clean(row.throughLine),
      openingState: clean(row.openingState) || notes[0] || '',
      closingState: clean(row.closingState) || (notes.length > 1 ? notes[notes.length - 1]! : ''),
      targetWords: row.targetWords === undefined ? null : asInt(row.targetWords) ?? null,
      hook: clean(row.hook),
      hookType: clean(row.hookType),
      throughLine: clean(row.throughLine) || clean(row.purpose),
      constraints: (row.constraints ?? []).map(clean).filter(item => item.length > 0),
      obligations: (row.obligations ?? []).flatMap(item => {
        const description = clean(item.description)
        return description.length === 0 ? [] : [{ id: clean(item.id) || description, description }]
      }),
      stateNotes: notes,
      scenes: (row.scenes ?? []).flatMap((scene, index) => {
        const purpose = clean(scene.purpose)
        const action = clean(scene.action)
        if (purpose.length === 0 && action.length === 0 && clean(scene.id).length === 0) return []
        return [{
          id: clean(scene.id) || `s${index + 1}`,
          purpose, action,
          obligationIds: (scene.obligationIds ?? []).map(clean).filter(item => item.length > 0),
          cast: (scene.cast ?? []).map(clean).filter(item => item.length > 0),
          pov: clean(scene.pov),
          misread: clean(scene.misread),
          pressure: clean(scene.pressure),
          turn: clean(scene.turn),
          valueShift: clean(scene.valueShift),
          payoff: clean(scene.payoff),
          ...(clean(scene.atmosphere).length === 0 ? {} : { atmosphere: clean(scene.atmosphere) }),
          ...(clean(scene.innerBeat).length === 0 ? {} : { innerBeat: clean(scene.innerBeat) }),
        }]
      }),
      dapc,
      emotion: clean(row.emotion),
      conflicts: (row.conflicts ?? []).flatMap(item => {
        const text = clean(item.text)
        return text.length === 0 ? [] : [{ sceneId: clean(item.sceneId), text }]
      }),
      openingMission: clean(row.openingMission),
      interactions: clean(row.interactions),
    })
  }
  return [...byChapter.values()].sort((left, right) => left.chapterNumber - right.chapterNumber)
}

function normalizeChapters(rows: readonly ArchiveChapterInput[], outlines: readonly ArchiveChapterOutline[]): ArchiveChapter[] {
  const byChapter = new Map<number, ArchiveChapter>()
  for (const row of rows) {
    const fromBody = row.bodyText === undefined ? undefined : readBody(row.bodyText)
    const fromContinuity = row.continuityText === undefined ? undefined : readContinuity(row.continuityText)
    const fromSnapshot = row.snapshotText === undefined ? undefined : readSnapshot(row.snapshotText)
    const chapterNumber = asInt(row.chapterNumber) ?? fromBody?.chapterNumber ?? fromContinuity?.chapterNumber
    if (chapterNumber === undefined) continue
    const outline = outlines.find(item => item.chapterNumber === chapterNumber)
    const scenes = row.scenes !== undefined && row.scenes.length > 0
      ? row.scenes.flatMap((scene, index) => {
        const paragraphs = scene.paragraphs ?? paragraphsOf(scene.text ?? '')
        return paragraphs.length === 0 ? [] : [{ id: clean(scene.id) || `s${index + 1}`, paragraphs }]
      })
      : (fromBody?.scenes ?? [])
    const plants = (row.plants !== undefined && row.plants.length > 0 ? row.plants : classifyPlants(fromContinuity?.plants ?? fromSnapshot?.plants ?? [], chapterNumber))
      .flatMap(item => {
        const text = clean(item.text)
        const kind = item.kind === 'plant' || item.kind === 'advance' || item.kind === 'payoff' ? item.kind : 'advance'
        return text.length === 0 ? [] : [{ id: clean(item.id) || text, text, kind }]
      })
    byChapter.set(chapterNumber, {
      chapterNumber,
      title: clean(row.title) || outline?.title || fromBody?.title || `第 ${chapterNumber} 章`,
      wordCount: asInt(row.wordCount) ?? fromBody?.wordCount ?? 0,
      minChapterWords: asInt(row.minChapterWords) ?? 3000,
      maxChapterWords: asInt(row.maxChapterWords) ?? 5000,
      targetWords: row.targetWords === undefined ? outline?.targetWords ?? null : asInt(row.targetWords) ?? null,
      timeline: (row.timeline ?? fromContinuity?.timeline ?? []).map(clean).filter(item => item.length > 0),
      plants,
      characters: (row.characters ?? fromContinuity?.characters ?? fromSnapshot?.characters ?? []).flatMap(item => {
        const name = clean(item.name)
        return name.length === 0 ? [] : [{ name, role: clean(item.role), state: clean(item.state) }]
      }),
      clues: (row.clues ?? fromSnapshot?.clues ?? []).map(clean).filter(item => item.length > 0),
      outlineSummary: clean(row.outlineSummary) || outline?.throughLine || outline?.purpose || '',
      scenes,
      repairCount: Math.max(0, asInt(row.repairCount) ?? 0),
    })
  }
  return [...byChapter.values()].sort((left, right) => left.chapterNumber - right.chapterNumber)
}

function normalizeRelationships(
  given: ArchiveAssemblyInput['relationships'],
  settings: readonly ArchiveSetting[],
  chapters: readonly ArchiveChapter[],
): NovelArchiveModel['relationships'] {
  const explicitNodes = (given?.nodes ?? []).flatMap(normalizePerson)
  const explicitEdges = (given?.edges ?? []).flatMap(edge => normalizeEdge(edge, explicitNodes))
  if (explicitNodes.length > 0) {
    return { source: clean(given?.source) || '档案', nodes: markHero(explicitNodes, settings), edges: explicitEdges }
  }
  const extracted = extractRelationships(settings, chapters)
  return { source: extracted.source, nodes: extracted.nodes, edges: extracted.edges }
}

function extractRelationships(settings: readonly ArchiveSetting[], chapters: readonly ArchiveChapter[]): NovelArchiveModel['relationships'] {
  const latest = chapters[chapters.length - 1]
  const heroName = heroNameFromSettings(settings)
  const specificRoles = specificRoleHints(settings)
  const genericRoles = genericRoleHints(settings)
  const people = new Map<string, ArchivePerson>()
  for (const character of latest?.characters ?? []) {
    const id = personId(character.name)
    const role = clean(character.role)
      || (heroName !== undefined && character.name === heroName ? '主角' : '')
      || specificRoles.get(character.name)
      || stateRole(character.state)
      || genericRoles.get(character.name)
      || ''
    people.set(id, { id, name: character.name, role, state: character.state, hero: false })
  }
  for (const [name, role] of roleHints(settings)) {
    const id = personId(name)
    const current = people.get(id)
    if (current === undefined) people.set(id, { id, name, role, state: '', hero: false })
    else if (current.role.length === 0) people.set(id, { ...current, role })
  }
  const nodes = markHero([...people.values()], settings).slice(0, MAX_PEOPLE)
  const byId = new Map(nodes.map(item => [item.id, item]))
  const known = new Set(byId.keys())
  const heroId = nodes.find(item => item.hero)?.id
  const drafts = new Map<string, RelationshipDraft>()
  const addEdge = (a: string, b: string, detail: string, priority: number) => {
    if (a === b || !known.has(a) || !known.has(b)) return
    const state = clean(detail)
    if (state.length === 0) return
    const key = [a, b].sort().join('|')
    const current = drafts.get(key)
    if (current !== undefined && current.priority >= priority) return
    drafts.set(key, { a, b, state, priority })
  }
  addSingleLineEdges(settings, addEdge)
  addSectionEdges(settings, nodes, heroId, addEdge)
  addStateFallbackEdges(nodes, heroId, drafts, addEdge)
  const edges = [...drafts.values()].map((draft, index) => ({
    id: `edge-${index + 1}`,
    a: draft.a,
    b: draft.b,
    type: relationLabel(draft.state, `${byId.get(draft.a)?.name ?? ''}与${byId.get(draft.b)?.name ?? ''}`),
    state: draft.state,
  }))
  const source = latest === undefined ? '设定' : `第 ${latest.chapterNumber} 章续写`
  return { source: nodes.length === 0 ? '' : source, nodes, edges }
}

interface RelationshipDraft {
  readonly a: string
  readonly b: string
  readonly state: string
  readonly priority: number
}

interface MarkdownBlock {
  readonly level: number
  readonly title: string
  readonly text: string
}

interface NamedRole {
  readonly name: string
  readonly role: string
}

const MAX_PEOPLE = 20
const MAX_MENTIONS_PER_SECTION = 4
const SPECIFIC_ROLE_CODES = new Set(['g2', 'e5', 'e6', 'e8', 'e2', 'e3', 'e4'])
const SECTION_CODES = new Set(['g2', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e8'])
const SINGLE_LINE_CODES = new Set(['g2', 'e8', 'e2', 'e1', 'e5', 'e6'])
const GENERIC_ROLE_HINTS: readonly { readonly code: string; readonly role: string }[] = [
  { code: 'e2', role: '情感线' }, { code: 'e3', role: '反派' },
  { code: 'e4', role: '阶段对手' }, { code: 'e5', role: '助攻' },
]
const GENERIC_ROLES = new Set(GENERIC_ROLE_HINTS.map(item => item.role))
const HERO_STOPWORDS = new Set(['主角', '设定', '人物', '角色', '简介', '概述', '说明', '关系', '主线', '情节', '开篇', '世界观', '穿越', '处境', '状态', '身份', '当前', '此刻'])
const ROLE_STOPWORDS = new Set(['关系', '事实', '人物关系', '关系事实', '开篇状态', '此刻想要', '想要', '转变', '供奉', '会什么', '不会什么', '说话', '想事', '处境', '当前', '状态', '做法', '吃法', '用途', '来历', '出处', '价格', '成本', '等级', '境界', '体系', '分类', '规则', '设定', '简介', '概述', '说明', '列表', '一览'])

function addSingleLineEdges(
  settings: readonly ArchiveSetting[],
  addEdge: (a: string, b: string, detail: string, priority: number) => void,
): void {
  for (const setting of settings.filter(item => SINGLE_LINE_CODES.has(item.code))) {
    for (const line of setting.markdown.replace(/&#35;|&#x23;/giu, '#').split('\n')) {
      const match = /([^\s—–\-|：:]{1,12})\s*[—–\-|]\s*([^\s—–\-|：:]{1,12})\s*[：:]\s*(.+)/u.exec(line)
        ?? /([^\s与和，。]{1,12})(?:与|和)([^\s与和，。：:]{1,12})[：:]\s*(.+)/u.exec(line)
      if (match === null) continue
      addEdge(personId(match[1]!.trim()), personId(match[2]!.trim()), match[3]!.trim(), 2)
    }
  }
}

function addSectionEdges(
  settings: readonly ArchiveSetting[],
  nodes: readonly ArchivePerson[],
  heroId: string | undefined,
  addEdge: (a: string, b: string, detail: string, priority: number) => void,
): void {
  const byName = new Map(nodes.flatMap(person => person.name.length === 0 ? [] : [[person.name, person] as const]))
  for (const setting of settings.filter(item => SECTION_CODES.has(item.code))) {
    let lastOwnerId: string | undefined
    for (const block of markdownBlocks(setting.markdown)) {
      const ownerName = headingName(block.title)
      const owner = ownerName === undefined ? undefined : byName.get(ownerName)
      const pairName = relationPairTarget(block.title)
      const pair = pairName === undefined ? undefined : byName.get(pairName)
      if (owner !== undefined) {
        const detail = relationshipDetail(block.text)
        if (detail !== undefined) {
          const mentioned = mentionedPeople(detail, owner.id, nodes)
          if (mentioned.length > 0) {
            for (const other of mentioned.slice(0, MAX_MENTIONS_PER_SECTION)) addEdge(owner.id, other.id, detail, 3)
          }
          if (owner.id !== heroId && heroId !== undefined && !mentioned.some(item => item.id === heroId)) {
            addEdge(owner.id, heroId, detail, 3)
          }
        }
      }
      if (pair !== undefined) {
        const detail = sectionParagraph(block.text)
        const from = heroId ?? lastOwnerId
        if (detail !== undefined && from !== undefined) addEdge(from, pair.id, detail, 3)
      }
      if (owner !== undefined) lastOwnerId = owner.id
    }
  }
}

function addStateFallbackEdges(
  nodes: readonly ArchivePerson[],
  heroId: string | undefined,
  drafts: ReadonlyMap<string, RelationshipDraft>,
  addEdge: (a: string, b: string, detail: string, priority: number) => void,
): void {
  const linked = new Set<string>()
  for (const draft of drafts.values()) {
    linked.add(draft.a)
    linked.add(draft.b)
  }
  const hero = heroId === undefined ? undefined : nodes.find(item => item.id === heroId)
  for (const person of nodes) {
    if (person.hero || person.id === heroId || linked.has(person.id) || person.state.length === 0) continue
    const mentioned = mentionedPeople(person.state, person.id, nodes)
    const other = hero !== undefined && mentioned.some(item => item.id === hero.id) ? hero : mentioned[0]
    if (other === undefined) continue
    addEdge(person.id, other.id, person.state, 1)
    linked.add(person.id)
    linked.add(other.id)
  }
}

function markdownBlocks(markdown: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = []
  let level = 0
  let title = ''
  let lines: string[] = []
  const flush = () => {
    if (title.length > 0) blocks.push({ level, title, text: lines.join('\n').trim() })
    lines = []
  }
  for (const line of markdown.replace(/&#35;|&#x23;/giu, '#').split('\n')) {
    const heading = /^(#{1,6})\s+(.+)$/u.exec(line.trim())
    if (heading !== null) {
      flush()
      level = heading[1]!.length
      title = (heading[2] ?? '').trim()
      continue
    }
    lines.push(line)
  }
  flush()
  return blocks
}

function headingName(title: string): string | undefined {
  const text = title.trim()
  const separated = /^([^\s（(：:，,、；;]{1,8})\s*(?:[（(]|[：:])/u.exec(text)
  if (separated !== null) return separated[1]!.trim()
  const plain = /^([^\s（(：:，,、；;·]{2,6})$/u.exec(text)
  return plain?.[1]?.trim()
}

function relationPairTarget(title: string): string | undefined {
  const match = /^与\s*([^\s的，,。：:（(]{1,8})\s*(?:的|之间|关系|往来|交易|[：:])/u.exec(title.trim())
  return match?.[1]?.trim()
}

function relationshipDetail(text: string): string | undefined {
  const match = /(?:关系事实|人物关系|关系)\s*[：:]\s*([\s\S]+)/u.exec(text)
  if (match === null) return undefined
  const paragraph = (match[1] ?? '').split(/\n\s*\n/u)[0] ?? ''
  const detail = clean(paragraph)
  return detail.length === 0 ? undefined : detail
}

function sectionParagraph(text: string): string | undefined {
  const block = text.split(/\n\s*\n/u).map(item => item.trim()).find(item => item.length > 0 && !item.startsWith('#'))
  return block === undefined ? undefined : clean(block)
}

function mentionedPeople(detail: string, selfId: string, people: readonly ArchivePerson[]): ArchivePerson[] {
  return people
    .flatMap(person => person.id === selfId || person.name.length === 0 ? [] : [{ person, at: detail.indexOf(person.name) }])
    .filter(item => item.at >= 0)
    .sort((left, right) => left.at - right.at)
    .map(item => item.person)
}

function relationLabel(detail: string, fallback: string): string {
  let label = clean(detail).replace(/^(?:关系事实|人物关系|关系)\s*[：:]\s*/u, '')
  label = label.split(/[。；;！？!?\n]/u)[0]?.trim() ?? label
  label = label.replace(/^(?:他们|她们|他|她|它|两人|二人|双方|对方|此人)\s*(?:对|与|和|跟|同|向|把|将|的|是|在)?\s*/u, '')
  label = label.replace(/^[“"'‘’]|["'”’]$/gu, '')
  label = label.replace(/^[，,、：:\s]+/u, '')
  return clip(label.length === 0 ? fallback : label, 14)
}

function heroNameFromSettings(settings: readonly ArchiveSetting[]): string | undefined {
  const setting = settings.find(item => item.code === 'e1')
  if (setting === undefined) return undefined
  const markdown = setting.markdown.replace(/&#35;|&#x23;/giu, '#')
  const explicit = /(?:姓名|名字|主角)\s*[：:]\s*([^\s，。；、：:（）()]{1,12})/u.exec(markdown)?.[1]
  if (explicit !== undefined && isPersonName(explicit)) return explicit
  const bold = /\*\*([^\s*]{1,8})\*\*/u.exec(markdown)?.[1]
  if (bold !== undefined && isPersonName(bold)) return bold
  const heading = /^\s*#{1,3}\s+(.+)$/mu.exec(markdown)?.[1]?.trim()
  if (heading === undefined) return undefined
  const separated = /^([^\s：:（(，,、；;]{1,8})\s*(?:[：:]|[（(])/u.exec(heading)?.[1]
  if (separated !== undefined && isPersonName(separated)) return separated
  const plain = /^([^\s：:（(，,、；;·]{2,5})$/u.exec(heading)?.[1]
  if (plain !== undefined && isPersonName(plain) && !HERO_STOPWORDS.has(plain)) return plain
  return undefined
}

function isPersonName(value: string): boolean {
  const name = value.trim()
  const length = [...name].length
  return length >= 2 && length <= 8 && /^[\p{Script=Han}A-Za-z0-9·]+$/u.test(name) && !HERO_STOPWORDS.has(name)
}

function headingIdentity(title: string): NamedRole | undefined {
  const match = /^([^\s（(：:，,、；;]{1,8})\s*[（(]([^）)]{1,40})[）)]\s*$/u.exec(title.trim())
  if (match === null) return undefined
  const name = match[1]!.trim()
  if (!isPersonName(name)) return undefined
  const role = (match[2] ?? '').split(/[，,、；;]/u)[0]!.trim()
  const length = [...role].length
  if (length === 0 || length > 10 || !/^[\p{Script=Han}A-Za-z0-9·]+$/u.test(role) || ROLE_STOPWORDS.has(role)) return undefined
  return { name, role }
}

function stateRole(state: string): string | undefined {
  const head = (state.split(/[。；;，,]/u)[0] ?? '').trim()
  const length = [...head].length
  if (length < 2 || length > 10) return undefined
  if (/^[被在他她它是已]/u.test(head) || !/^[\p{Script=Han}A-Za-z0-9·]+$/u.test(head)) return undefined
  if (ROLE_STOPWORDS.has(head) || HERO_STOPWORDS.has(head)) return undefined
  return head
}

function specificRoleHints(settings: readonly ArchiveSetting[]): Map<string, string> {
  const hero = heroNameFromSettings(settings)
  const found = new Map<string, string>()
  for (const setting of settings.filter(item => SPECIFIC_ROLE_CODES.has(item.code))) {
    for (const block of markdownBlocks(setting.markdown)) {
      const person = headingIdentity(block.title)
      if (person === undefined || person.name === hero || found.has(person.name)) continue
      found.set(person.name, person.role)
    }
  }
  return found
}

function genericRoleHints(settings: readonly ArchiveSetting[]): Map<string, string> {
  const found = new Map<string, string>()
  for (const hint of GENERIC_ROLE_HINTS) {
    const setting = settings.find(item => item.code === hint.code)
    if (setting === undefined) continue
    const named = /(?:姓名|名字|主角|反派)\s*[：:]\s*([^\s，。；]{1,12})/u.exec(setting.markdown)?.[1]
      ?? /\*\*([^\s*]{1,8})\*\*/u.exec(setting.markdown)?.[1]
    if (named !== undefined && !found.has(named)) found.set(named, hint.role)
  }
  return found
}

function roleHints(settings: readonly ArchiveSetting[]): Map<string, string> {
  const found = new Map<string, string>()
  const hero = heroNameFromSettings(settings)
  if (hero !== undefined) found.set(hero, '主角')
  for (const [name, role] of specificRoleHints(settings)) if (!found.has(name)) found.set(name, role)
  for (const [name, role] of genericRoleHints(settings)) if (!found.has(name)) found.set(name, role)
  return found
}

function markHero(nodes: readonly ArchivePerson[], settings: readonly ArchiveSetting[]): ArchivePerson[] {
  const hinted = roleHints(settings)
  const heroName = [...hinted.entries()].find(([, role]) => role === '主角')?.[0]
  const index = nodes.findIndex(item => item.hero || item.role.includes('主角') || item.name === heroName)
  const heroAt = index < 0 ? 0 : index
  return nodes.map((item, at) => at === heroAt && nodes.length > 0
    ? { ...item, hero: true, role: item.role.length === 0 || GENERIC_ROLES.has(item.role) ? '主角' : item.role }
    : { ...item, hero: false })
}

function normalizePerson(person: Partial<ArchivePerson>): ArchivePerson[] {
  const name = clean(person.name)
  if (name.length === 0) return []
  return [{ id: clean(person.id) || personId(name), name, role: clean(person.role), state: clean(person.state), hero: person.hero === true }]
}

function normalizeEdge(edge: Partial<ArchiveEdge>, nodes: readonly ArchivePerson[]): ArchiveEdge[] {
  const a = clean(edge.a)
  const b = clean(edge.b)
  if (a.length === 0 || b.length === 0 || a === b) return []
  if (!nodes.some(item => item.id === a) || !nodes.some(item => item.id === b)) return []
  return [{ id: clean(edge.id) || `${a}-${b}`, a, b, type: clean(edge.type) || '关联', state: clean(edge.state) }]
}

function personId(name: string): string {
  const slug = [...name].map(char => /[a-z0-9]/iu.test(char) ? char.toLowerCase() : `u${char.codePointAt(0)!.toString(16)}`).join('')
  return `p-${slug}`
}

function normalizeParts(given: readonly Partial<ArchivePart>[] | undefined, chapters: readonly { readonly chapterNumber: number; readonly title: string; readonly purpose: string }[]): ArchivePart[] {
  const explicit = (given ?? []).flatMap(part => {
    const fromChapter = asInt(part.fromChapter)
    const toChapter = asInt(part.toChapter)
    const name = clean(part.name)
    if (fromChapter === undefined || toChapter === undefined || name.length === 0) return []
    const events = (part.events ?? []).map(clean).filter(item => item.length > 0)
    const width = asInt(part.width) ?? Math.max(1, toChapter - fromChapter + 1)
    return [{ name, fromChapter, toChapter, events, width }]
  })
  if (explicit.length > 0) return explicit
  if (chapters.length === 0) return []
  const size = Math.max(1, Math.ceil(chapters.length / Math.min(6, chapters.length)))
  const parts: ArchivePart[] = []
  for (let offset = 0; offset < chapters.length; offset += size) {
    const slice = chapters.slice(offset, offset + size)
    const fromChapter = slice[0]!.chapterNumber
    const toChapter = slice[slice.length - 1]!.chapterNumber
    parts.push({
      name: chapters.length <= size ? '全书' : `第 ${parts.length + 1} 部`,
      fromChapter, toChapter, width: slice.length,
      events: slice.map(chapter => `第${chapter.chapterNumber}章 ${chapter.title}：${chapter.purpose}`.replace(/：$/u, '')),
    })
  }
  return parts
}

function normalizeForeshadows(given: readonly Partial<ArchiveForeshadow>[] | undefined, parsed: readonly ArchiveForeshadow[]): ArchiveForeshadow[] {
  const rows = (given ?? parsed).flatMap(item => {
    const plant = clean(item.plant)
    return plant.length === 0 ? [] : [{ id: clean(item.id) || plant, plant, payoff: clean(item.payoff) }]
  })
  const seen = new Set<string>()
  return rows.filter(item => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
}

function obligationsOf(
  chapters: readonly { readonly chapterNumber: number; readonly obligations: readonly { readonly id: string; readonly description: string }[] }[],
  foreshadows: readonly ArchiveForeshadow[],
  satisfied: ReadonlySet<string>,
): ArchiveObligation[] {
  const rows: ArchiveObligation[] = []
  const seen = new Set<string>()
  for (const chapter of chapters) {
    for (const item of chapter.obligations) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      rows.push({ id: item.id, type: item.id.startsWith('f') || item.description.includes('伏笔') ? 'foreshadow' : 'obligation', text: item.description, status: satisfied.has(item.id) ? 'satisfied' : 'open' })
    }
  }
  for (const item of foreshadows) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    rows.push({ id: item.id, type: 'foreshadow', text: item.payoff.length > 0 ? `${item.plant} → ${item.payoff}` : item.plant, status: satisfied.has(item.id) ? 'satisfied' : 'open' })
  }
  return rows
}

function normalizeCards(given: readonly Partial<ArchiveStyleCard>[] | undefined, parsed: readonly ArchiveStyleCard[]): ArchiveStyleCard[] {
  return (given ?? parsed).flatMap(item => {
    const title = clean(item.title)
    const text = clean(item.text)
    return title.length === 0 || text.length === 0 ? [] : [{ title, text }]
  })
}

function styleFromMarkdown(markdown: string): { readonly goals: string[]; readonly foreshadows: ArchiveForeshadow[]; readonly styleDirectives: ArchiveStyleCard[]; readonly avoidList: string[] } {
  const sections = markdownSections(markdown)
  const style = sections.get('文风') ?? sections.get('文风指令') ?? ''
  const cards = markdownSections(style)
  const directives = [...cards.entries()].flatMap(([title, text]) => title === '避免' ? [] : [{ title, text: text.trim() }])
  return {
    goals: listItems(sections.get('阶段目标') ?? ''),
    foreshadows: foreshadowRows(sections.get('伏笔') ?? sections.get('伏笔设计') ?? ''),
    styleDirectives: directives.filter(item => item.text.length > 0),
    avoidList: listItems(sections.get('避免') ?? cards.get('避免') ?? ''),
  }
}

function markdownSections(markdown: string): Map<string, string> {
  const sections = new Map<string, string>()
  let title = ''
  let lines: string[] = []
  const flush = () => {
    if (title.length > 0) sections.set(title, lines.join('\n').trim())
    lines = []
  }
  for (const line of markdown.split('\n')) {
    const heading = /^#{1,4}\s+(.+)$/u.exec(line.trim())
    if (heading !== null) {
      flush()
      title = (heading[1] ?? '').replace(/[：:]\s*$/u, '').trim()
      continue
    }
    lines.push(line)
  }
  flush()
  return sections
}

function listItems(markdown: string): string[] {
  return markdown.split('\n').flatMap(line => {
    const item = /^\s*(?:[-*]|\d+[.)])\s+(.+)$/u.exec(line)
    return item === null ? [] : [(item[1] ?? '').trim()]
  }).filter(item => item.length > 0)
}

function foreshadowRows(markdown: string): ArchiveForeshadow[] {
  const rows: ArchiveForeshadow[] = []
  for (const line of markdown.split('\n')) {
    const cells = line.split('|').map(cell => cell.trim()).filter(cell => cell.length > 0 && !/^[-:]+$/u.test(cell))
    if (cells.length >= 3 && !cells.includes('编号') && !cells.includes('埋设')) {
      rows.push({ id: cells[0]!, plant: cells[1]!, payoff: cells[2]! })
      continue
    }
    const pair = /^(?:[-*]\s*)?(\S+)\s*[：:]\s*(.+?)\s*(?:→|->|=>)\s*(.+)$/u.exec(line.trim())
    if (pair !== null) rows.push({ id: pair[1] ?? '', plant: pair[2] ?? '', payoff: pair[3] ?? '' })
  }
  return rows
}

function firstParagraph(markdown: string): string {
  const blocks = markdown.split(/\n{2,}/u).map(block => block.trim()).filter(block => block.length > 0 && !block.startsWith('#'))
  return blocks[0]?.replace(/^主线\s*[：:]\s*/u, '') ?? ''
}

function readBody(text: string): { readonly chapterNumber: number; readonly title: string; readonly wordCount: number; readonly scenes: { readonly id: string; readonly paragraphs: string[] }[] } | undefined {
  const parsed = StageOutputSchemas.body.safeParse(readJson(text))
  if (!parsed.success) return undefined
  return {
    chapterNumber: parsed.data.chapterNumber,
    title: '',
    wordCount: countStoryWords(assembleBody(parsed.data)),
    scenes: parsed.data.scenes.map(scene => ({ id: scene.sceneId, paragraphs: paragraphsOf(scene.text) })),
  }
}

function readContinuity(text: string): { readonly chapterNumber: number; readonly timeline: string[]; readonly plants: ForeshadowPlant[]; readonly characters: { readonly name: string; readonly role: string; readonly state: string }[] } | undefined {
  const parsed = StageOutputSchemas.continuity.safeParse(readJson(text))
  if (!parsed.success) return undefined
  return {
    chapterNumber: parsed.data.chapterNumber,
    timeline: parsed.data.timeline.map(item => item.event),
    plants: parsed.data.plants ?? [],
    characters: parsed.data.characters.map(item => ({ name: item.name, role: item.name_note ?? '', state: item.state })),
  }
}

function readSnapshot(text: string): { readonly plants: ForeshadowPlant[]; readonly characters: { readonly name: string; readonly role: string; readonly state: string }[]; readonly clues: string[] } | undefined {
  const parsed = StageOutputSchemas['continuity-snapshot'].safeParse(readJson(text))
  if (!parsed.success) return undefined
  return {
    plants: parsed.data.plants ?? [],
    characters: parsed.data.characterStatus.map(item => ({ name: item.name, role: '', state: item.status })),
    clues: [...parsed.data.unrecoveredForeshadowing, ...parsed.data.usedPlotBridges].map(item => item.note),
  }
}

function classifyPlants(plants: readonly ForeshadowPlant[], chapterNumber: number): ArchivePlant[] {
  return plants.map(plant => ({
    id: plant.id,
    text: plant.text,
    kind: plant.status === 'paid' && plant.paidChapter === chapterNumber ? 'payoff' : plant.plantedChapter === chapterNumber ? 'plant' : 'advance',
  }))
}

function readScene(value: unknown): { id: string; purpose: string; action: string; obligationIds: string[]; cast?: string[]; pov?: string; misread?: string; pressure?: string; turn?: string; valueShift?: string; payoff?: string; atmosphere?: string; innerBeat?: string }[] {
  const row = asRecord(value)
  if (row === undefined) return []
  const id = asText(row.id)
  if (id === undefined) return []
  const pov = asText(row.pov)
  const misread = asText(row.misread)
  const pressure = asText(row.pressure)
  const turn = asText(row.turn)
  const valueShift = asText(row.valueShift)
  const payoff = asText(row.payoff)
  const atmosphere = asText(row.atmosphere)
  const innerBeat = asText(row.innerBeat)
  const cast = asArray(row.cast).flatMap(item => {
    const name = asText(item)
    return name === undefined ? [] : [name]
  })
  return [{
    id, purpose: asText(row.purpose) ?? '', action: asText(row.action) ?? '',
    obligationIds: asArray(row.obligationIds).flatMap(item => {
      const name = asText(item)
      return name === undefined ? [] : [name]
    }),
    ...(cast.length === 0 ? {} : { cast }),
    ...(pov === undefined ? {} : { pov }),
    ...(misread === undefined ? {} : { misread }),
    ...(pressure === undefined ? {} : { pressure }),
    ...(turn === undefined ? {} : { turn }),
    ...(valueShift === undefined ? {} : { valueShift }),
    ...(payoff === undefined ? {} : { payoff }),
    ...(atmosphere === undefined ? {} : { atmosphere }),
    ...(innerBeat === undefined ? {} : { innerBeat }),
  }]
}

function readObligations(value: unknown): { id: string; description: string }[] {
  return asArray(value).flatMap(item => {
    const row = asRecord(item)
    const description = asText(row?.description)
    if (description === undefined) return []
    return [{ id: asText(row?.id) ?? description, description }]
  })
}

function readFacts(value: unknown): { id: string; statement: string }[] {
  return asArray(value).flatMap(item => {
    const row = asRecord(item)
    const statement = asText(row?.statement)
    return statement === undefined ? [] : [{ id: asText(row?.id) ?? 'fact', statement }]
  })
}

function readDapc(value: unknown): ArchiveDapc | null {
  const record = asRecord(value)
  if (record === undefined) return null
  return compactDapc({
    desire: asText(record.desire) ?? asText(record.Desire) ?? '',
    action: asText(record.action) ?? asText(record.Action) ?? '',
    price: asText(record.price) ?? asText(record.Price) ?? '',
    change: asText(record.change) ?? asText(record.Change) ?? '',
  })
}

function compactDapc(value: Partial<ArchiveDapc>): ArchiveDapc | null {
  const dapc = { desire: clean(value.desire), action: clean(value.action), price: clean(value.price), change: clean(value.change) }
  return dapc.desire.length + dapc.action.length + dapc.price.length + dapc.change.length === 0 ? null : dapc
}

function paragraphsOf(text: string): string[] {
  return text.split(/\n{2,}/u).map(item => item.trim()).filter(item => item.length > 0)
}

function readJson(text: string): unknown {
  try { return JSON.parse(text) as unknown }
  catch { return undefined }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** @param value - A stored or loosely supplied pitch card. @returns The non-blank fields, or nothing when the card is absent or empty. */
function readPitch(value: unknown): ArchiveBookOutlinePitch | undefined {
  const record = asRecord(value)
  if (record === undefined) return undefined
  const titleOptions = pitchList(record.titleOptions)
  const cheatExamples = pitchList(record.cheatExamples)
  const mustSeeScenes = pitchList(record.mustSeeScenes)
  const oneLineHook = clean(asText(record.oneLineHook))
  const coreRelationLock = clean(asText(record.coreRelationLock))
  const storyGenes = readStoryGenes(record.storyGenes)
  const openingOptions = readOpeningOptions(record.openingOptions)
  const pitch: ArchiveBookOutlinePitch = {
    ...(titleOptions.length === 0 ? {} : { titleOptions }),
    ...(oneLineHook.length === 0 ? {} : { oneLineHook }),
    ...(cheatExamples.length === 0 ? {} : { cheatExamples }),
    ...(coreRelationLock.length === 0 ? {} : { coreRelationLock }),
    ...(mustSeeScenes.length === 0 ? {} : { mustSeeScenes }),
    ...(storyGenes === undefined ? {} : { storyGenes }),
    ...(openingOptions === undefined ? {} : { openingOptions }),
  }
  return Object.keys(pitch).length === 0 ? undefined : pitch
}

/** @param value - A stored story-gene object. @returns The non-blank fields, or nothing when every field is blank. */
function readStoryGenes(value: unknown): ArchiveStoryGenes | undefined {
  const record = asRecord(value)
  if (record === undefined) return undefined
  const emotionTags = pitchList(record.emotionTags)
  const keywordPool = pitchList(record.keywordPool)
  const ultimateHook = clean(asText(record.ultimateHook))
  const genes: ArchiveStoryGenes = {
    ...(emotionTags.length === 0 ? {} : { emotionTags }),
    ...(keywordPool.length === 0 ? {} : { keywordPool }),
    ...(ultimateHook.length === 0 ? {} : { ultimateHook }),
  }
  return Object.keys(genes).length === 0 ? undefined : genes
}

/** @param value - A stored opening-candidate list. @returns Candidates that have both a style and a preview. */
function readOpeningOptions(value: unknown): readonly ArchiveOpeningOption[] | undefined {
  const options = asArray(value).flatMap(item => {
    const record = asRecord(item)
    if (record === undefined) return []
    const style = clean(asText(record.style))
    const preview = clean(asText(record.preview))
    if (style.length === 0 || preview.length === 0) return []
    return [{ style, preview }]
  })
  return options.length === 0 ? undefined : options
}

/** @param value - A loosely typed list of pitch lines. @returns The non-blank lines, in order. */
function pitchList(value: unknown): string[] {
  return asArray(value).map(item => clean(asText(item))).filter(item => item.length > 0)
}

function asText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function asInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function clean(value: string | undefined): string {
  return value?.replace(/\s+/gu, ' ').trim() ?? ''
}

function clip(value: string, max: number): string {
  const text = value.replace(/\s+/gu, ' ').trim()
  return [...text].length <= max ? text : `${[...text].slice(0, max).join('')}…`
}

function firstText(...values: (string | undefined)[]): string {
  return values.map(value => value?.trim() ?? '').find(value => value.length > 0) ?? ''
}
