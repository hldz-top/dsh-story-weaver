/**
 * Reader-facing plain-text view of a stored artifact, served to review stages so that every quote they can copy is
 * prose rather than JSON scaffolding. A chapter body becomes exactly its assembled scenes (the text its evidence is
 * checked against); another structured (JSON) artifact becomes its human-readable string values, one per line, with
 * field names, identifiers, digests and JSON punctuation removed; plain-text artifacts are served unchanged.
 */
import { assembleBody } from './body-text.ts'
import { settingsCollectionSchema } from './manuscript-records.ts'
import { StageOutputSchemas } from './stage-output.ts'

/** A string value that is only an identifier, digest, code or enum literal, never reader-facing prose. */
const IDENTIFIER = /^[\w.:/@+-]*$/u

function strings(value: unknown, into: string[]): void {
  if (typeof value === 'string') { if (value.trim().length > 0 && !IDENTIFIER.test(value)) into.push(value) }
  else if (Array.isArray(value)) for (const item of value) strings(item, into)
  else if (value !== null && typeof value === 'object') for (const item of Object.values(value)) strings(item, into)
}

/** @param kind - Stored artifact kind. @param text - Exact stored text. @returns The plain-text view; deterministic for a given stored text. */
export function proseView(kind: string, text: string): string {
  if (!/^\s*[[{]/u.test(text)) return text
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { return text }
  if (kind === 'body') {
    const body = StageOutputSchemas.body.safeParse(parsed)
    if (body.success) return assembleBody(body.data)
  }
  const values: string[] = []
  strings(parsed, values)
  return values.join('\n')
}

/**
 * Body-stage view of one outline: what happens in this chapter, and what the characters do now.
 * Book outlines contribute only this chapter's title, purpose and obligation descriptions.
 * Chapter outlines contribute the title, through-line, obligation descriptions, and each scene's purpose and action.
 * Word targets, constraints, state notes and the rest of the book are not in this view, so a beat table or a percentage
 * position stored on the outline is not handed to the writer. Other kinds are returned unchanged.
 * @param kind - Stored artifact kind. @param text - Exact stored text. @param chapterNumber - The chapter being written.
 * @returns The feed text. A value that is not an outline of this chapter is returned unchanged.
 */
export function bodyFeed(kind: string, text: string, chapterNumber: number): string {
  if (kind !== 'book-outline' && kind !== 'chapter-outline') return text
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { return text }
  if (kind === 'book-outline') {
    const outline = StageOutputSchemas['book-outline'].safeParse(parsed)
    const chapter = outline.success ? outline.data.chapters.find(item => item.chapterNumber === chapterNumber) : undefined
    if (chapter === undefined) return text
    return [chapter.title, chapter.purpose, ...chapter.obligations.map(item => item.description)].join('\n')
  }
  const outline = StageOutputSchemas['chapter-outline'].safeParse(parsed)
  if (!outline.success || outline.data.chapterNumber !== chapterNumber) return text
  // Version 20 outlines carry the scene dramatic skeleton and the chapter cliffhanger. They are served as a readable
  // Chinese structure instead of one bare line per scene, and the obligation list is left to the body brief's
  // dedicated `本章必做事件` block so the same events are not pasted twice. Version 23 adds the per-scene `payoff` as one
  // more readable line; an outline without any of these fields keeps the historical feed byte for byte.
  const scenes = outline.data.scenes
  const dramatic = outline.data.cliffhanger !== undefined
    || scenes.some(scene => scene.pressure !== undefined || scene.turn !== undefined || scene.valueShift !== undefined || scene.payoff !== undefined || scene.atmosphere !== undefined || scene.innerBeat !== undefined)
  if (dramatic) {
    const lines = [outline.data.title, outline.data.throughLine]
    for (const scene of scenes) {
      lines.push(`### 场景 ${scene.id}`, `目标：${scene.purpose}`)
      if (scene.atmosphere !== undefined) lines.push(`场景氛围：${scene.atmosphere}`)
      if (scene.innerBeat !== undefined) lines.push(`内心拐点：${scene.innerBeat}`)
      if (scene.pressure !== undefined) lines.push(`施压与赌注：${scene.pressure}`)
      if (scene.turn !== undefined) lines.push(`受阻升级：${scene.turn}`)
      if (scene.valueShift !== undefined) lines.push(`极性反转：${scene.valueShift}`)
      if (scene.payoff !== undefined) lines.push(`看点与反应：${scene.payoff}`)
      lines.push(`动作要点：${scene.action}`)
    }
    if (outline.data.cliffhanger !== undefined) lines.push('## 章末断章卡点', outline.data.cliffhanger)
    return lines.join('\n')
  }
  // A version-1–19 outline keeps the historical feed byte for byte.
  return [outline.data.title, outline.data.throughLine, ...outline.data.obligations.map(item => item.description),
    ...scenes.flatMap(scene => [scene.purpose, scene.action])].join('\n')
}

/** Default cap of the version-19 hard-fact card, in Unicode code points. */
export const SETTINGS_FACT_CARD_CHARS = 2500
/** Expanded cap used by prompt version 26 so place sensory anchors and character interiority seeds survive alongside hard facts. */
export const SETTINGS_FACT_CARD_V26_CHARS = 3800
/** Longest line that may still count as one hard-fact sentence rather than an essay paragraph. */
const MAX_FACT_LINE_CHARS = 50
/** Longest texture-anchor line (sensory place cues or character interiority/tells) kept in a version-26 card. */
const MAX_TEXTURE_LINE_CHARS = 120
/**
 * A short line that states a fact rather than narrating: it carries a number, a colon, a bracketed name, or a Latin
 * proper noun. A longer paragraph, however factual, is dropped so the card keeps facts and loses the gazetteer prose.
 */
const SHORT_FACT_LINE = /[\d０-９]|[：:]|[\u4e00-\u9fff]{2,4}[（(]|\b[A-Z][A-Za-z]{1,}\b/u
/** Keywords identifying concise sensory place anchors or character interiority/habit seeds. */
const TEXTURE_SEED_LINE = /气味|声音|触感|温度|体感|标志物件|感官|锚点|底色|软肋|愧疚|身体信号|闪回|习惯|说话|外貌|口头禅/u

/** @param text - Any text. @param maxChars - Positive code-point cap. @returns The text cut to the cap without splitting a surrogate pair. */
function boundedText(text: string, maxChars: number): string {
  const chars = [...text]
  return chars.length <= maxChars ? text : chars.slice(0, maxChars).join('')
}

/**
 * Hard-fact lines of one dimension's Markdown. Headings, list items and table rows survive whole so the e5/e6
 * character tables and the price/rank lists reach the writer; a short fact sentence survives; a long narrative
 * paragraph is dropped. Duplicates keep their first occurrence.
 * @param markdown - The dimension's stored `contentMarkdown`.
 * @returns The retained lines in their original order.
 */
function hardFactLines(markdown: string, keepTextureSeeds = false): string[] {
  const kept: string[] = []
  const seen = new Set<string>()
  for (const raw of markdown.split(/\r?\n/u)) {
    const line = raw.trim()
    if (line.length === 0 || seen.has(line)) continue
    const structured = /^#{1,3}\s/u.test(line) || /^[-*•]\s/u.test(line) || line.startsWith('|')
    const chars = [...line].length
    const textureSeed = keepTextureSeeds && chars <= MAX_TEXTURE_LINE_CHARS && TEXTURE_SEED_LINE.test(line)
    if (!structured && !textureSeed && (chars > MAX_FACT_LINE_CHARS || !SHORT_FACT_LINE.test(line))) continue
    seen.add(line)
    kept.push(line)
  }
  return kept
}

/**
 * Version-19 body view of the assembled settings: the hard facts a writer must not contradict, without the long cold
 * gazetteer prose. Facts and the e5/e6 character tables are kept first, then the remaining lines are trimmed evenly
 * across dimensions until the cap is reached. Anything that is not a settings collection is returned truncated, so
 * the stage still has bounded material.
 * @param text - Exact stored settings text (a settings collection JSON, or any other text).
 * @param maxChars - Code-point cap of the card. Defaults to {@link SETTINGS_FACT_CARD_CHARS}.
 * @returns The hard-fact card, never longer than `maxChars`.
 */
export function settingsFactCard(text: string, maxChars = SETTINGS_FACT_CARD_CHARS, options?: { readonly keepTextureSeeds?: boolean }): string {
  const cap = Number.isSafeInteger(maxChars) && maxChars > 0 ? maxChars : SETTINGS_FACT_CARD_CHARS
  const keepTextureSeeds = options?.keepTextureSeeds === true
  if (!/^\s*[[{]/u.test(text)) return boundedText(text, cap)
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { return boundedText(text, cap) }
  const collection = settingsCollectionSchema.safeParse(parsed)
  if (!collection.success) return boundedText(text, cap)
  const seen = new Set<string>()
  const blocks = collection.data.dimensions.map(dimension => {
    const header = `[${dimension.dimensionCode}]`
    const priority: string[] = []
    const secondary: string[] = []
    const take = (line: string): boolean => {
      if (seen.has(line)) return false
      seen.add(line)
      return true
    }
    for (const fact of dimension.facts) {
      const statement = fact.statement.trim()
      if (statement.length > 0 && take(statement)) priority.push(statement)
    }
    const table = dimension.dimensionCode === 'e5' || dimension.dimensionCode === 'e6'
    for (const line of hardFactLines(dimension.contentMarkdown, keepTextureSeeds)) {
      if (table && line.startsWith('|')) { if (take(line)) priority.push(line); continue }
      if (keepTextureSeeds && TEXTURE_SEED_LINE.test(line) && [...line].length <= MAX_TEXTURE_LINE_CHARS) {
        if (take(line)) priority.push(line)
        continue
      }
      if (take(line)) secondary.push(line)
    }
    return { header, priority, secondary, secondaryTaken: 0 }
  })
  const mandatory = blocks.flatMap(block => [block.header, ...block.priority])
  const mandatoryText = mandatory.join('\n')
  if ([...mandatoryText].length >= cap) return boundedText(mandatoryText, cap)
  let remaining = cap - [...mandatoryText].length
  // Round-robin one line per dimension at a time, so one long list cannot starve the other dimensions.
  for (let added = true; added && remaining > 0;) {
    added = false
    for (const block of blocks) {
      const line = block.secondary[block.secondaryTaken]
      if (line === undefined) continue
      const cost = [...line].length + 1
      if (cost > remaining) continue
      block.secondaryTaken += 1
      remaining -= cost
      added = true
      if (remaining <= 0) break
    }
  }
  const rendered = blocks.flatMap(block => [block.header, ...block.priority, ...block.secondary.slice(0, block.secondaryTaken)])
  return boundedText(rendered.join('\n'), cap)
}
