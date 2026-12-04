/**
 * Deterministic character-voice and cognition ledgers for one chapter.
 *
 * Every input is text the host already stored: the creative brief, the adopted settings dimensions, the previous
 * continuity snapshots and the assembled chapter. Nothing here calls a model, so the same input always yields the
 * same brief, the same findings and the same repair sentence.
 *
 * Voice profiles come from the e5/e6 声纹表 when the character card parsed. When a book has no card, the host still
 * reads speech rules, catchphrases and forbidden phrases from the brief or settings Markdown: a writer told
 * "韩铁衣嘴硬" needs the same one-line reminder. A profile is enforced only inside dialogue attributed to that
 * character, so another character, or the narrator, may use the same words.
 *
 * The cognition ledger records, per character, what the brief and settings say they know, do not know, explicitly
 * hide and misread. The body stage receives a compact brief; the review stage receives the concrete leaks. A secret
 * is a fact the stored text marks unknown to a character, or a `秘密` line; a misread is what a character is stated
 * to believe wrongly. The ledger never decides whether a chapter is applied: findings are advisory and the repair budget is
 * the existing one.
 */
import { narrationOf } from './ai-tone.ts'
import { countHanChars } from './body-text.ts'
import type { CharacterSheet, CharacterVoice } from './character-sheet.ts'

/** Han-character budget of one chapter's voice brief. */
export const VOICE_BRIEF_MAX_HAN = 600
/** Han-character budget of one chapter's cognition brief. */
export const COGNITION_BRIEF_MAX_HAN = 500
/** Review check id of a voice finding. It matches the existing blocking `character-voice` review check. */
export const VOICE_CHECK = 'character-voice'
/** Check id of a cognition finding. */
export const COGNITION_CHECK = 'cognition-ledger'
/** Most voice findings one body review appends. */
export const MAX_VOICE_FINDINGS = 12
/** Most cognition findings one body review appends. */
export const MAX_COGNITION_FINDINGS = 12
const MAX_FACT_CHARS = 48
const MAX_SYNTAX_CHARS = 28
const MAX_EXCERPT_CHARS = 60
const MAX_ENTRIES_PER_KIND = 6

const HAN = /\p{Script=Han}/u

/** One character's enforced voice. `forbidden` keeps each rule once, in text order. */
export interface VoiceProfile {
  readonly name: string
  /** 句式: sentence length and shape. */
  readonly syntax: string
  /** 专属词 or catchphrases. */
  readonly lexicon: readonly string[]
  /** 称呼主角. */
  readonly addressForProtagonist: string
  /** 自称. */
  readonly selfReference: string
  /** 身体签: a repeated physical tell. */
  readonly mannerism: string
  /** 禁语: phrases this character never says. */
  readonly forbidden: readonly string[]
  /** Where the profile came from. `settings` means the e5/e6 card was absent and Markdown was read instead. */
  readonly source: 'character-sheet' | 'settings'
}

/** What a chapter did wrong with one character's voice. */
export type VoiceViolationKind = 'forbidden' | 'self-reference' | 'address'

/** One deterministic voice finding. The excerpt is an exact substring of the assembled chapter. */
export interface VoiceViolation {
  readonly check: typeof VOICE_CHECK
  readonly kind: VoiceViolationKind
  /** Character whose rule was broken. */
  readonly character: string
  /** The phrase the chapter used, exactly as found. */
  readonly phrase: string
  /** The rule that phrase broke: a forbidden rule, the declared 自称, or the declared 称呼主角. */
  readonly expected: string
  readonly excerpt: string
}

/** Options of {@link formatVoiceBrief}. */
export interface VoiceBriefOptions {
  /** Names in the chapter's cast. When present, only those profiles are formatted, in cast order. */
  readonly cast?: readonly string[]
  /** Chapter text. Used when no cast is given, so only characters who appear are formatted. */
  readonly chapterText?: string
  /** Han-character budget. Default {@link VOICE_BRIEF_MAX_HAN}. */
  readonly maxHan?: number
}

/** Options of {@link checkVoiceViolations}. */
export interface VoiceCheckOptions {
  /** Protagonist name from the book outline. Used to notice a character addressing them by name instead of the rule. */
  readonly protagonistName?: string | null
  /** Finding cap. Default {@link MAX_VOICE_FINDINGS}. */
  readonly maxFindings?: number
}

/** One fact hidden from at least one character. An empty `hiddenFrom` means every named character. */
export interface CognitionSecret {
  readonly fact: string
  readonly hiddenFrom: readonly string[]
  /** Characters stated to know this same fact. */
  readonly holders: readonly string[]
}

/** One character's knowledge boundary. `secrets` excludes facts already listed in `unknowns`. */
export interface CognitionBoundary {
  readonly name: string
  readonly knows: readonly string[]
  readonly unknowns: readonly string[]
  readonly secrets: readonly string[]
  readonly misreads: readonly string[]
}

/** The chapter's knowledge boundaries and the secrets between them. */
export interface CognitionLedger {
  readonly povCharacter: string | null
  readonly boundaries: readonly CognitionBoundary[]
  readonly secrets: readonly CognitionSecret[]
}

/** Sources the ledger reads. Every text is stored, already-adopted content. */
export interface CognitionLedgerInput {
  readonly briefText?: string
  readonly settingsTexts?: readonly string[]
  /** Stored continuity snapshots, as their exact JSON or plain note text. */
  readonly snapshots?: readonly string[]
  /** Known cast names, so a sentence can name a character before any label introduces them. */
  readonly characters?: readonly string[]
  readonly povCharacter?: string | null
}

/** Options of {@link formatCognitionBrief}. */
export interface CognitionBriefOptions {
  /** Names in the chapter's cast. When present, only those boundaries are formatted, in cast order. */
  readonly cast?: readonly string[]
  /** Han-character budget. Default {@link COGNITION_BRIEF_MAX_HAN}. */
  readonly maxHan?: number
}

/** What a chapter leaked. */
export type CognitionLeakKind = 'secret' | 'narrator-irony'

/** One deterministic cognition finding. */
export interface CognitionLeak {
  readonly check: typeof COGNITION_CHECK
  readonly kind: CognitionLeakKind
  /** Character who stated a fact unknown to them. Null for a narrator-irony slip. */
  readonly character: string | null
  /** The fact, or the irony phrase the narrator used. */
  readonly fact: string
  readonly excerpt: string
}

function isHan(char: string): boolean {
  return HAN.test(char)
}

/** @returns The text, cut with an ellipsis once it holds `maxHan` Han characters. */
function clipHan(text: string, maxHan: number): string {
  let han = 0
  let kept = ''
  for (const char of text) {
    if (isHan(char)) {
      if (han >= maxHan) return `${kept}…`
      han += 1
    }
    kept += char
  }
  return kept
}

/** @returns The text, cut with an ellipsis once it holds `maxChars` Unicode code points. */
function clipChars(text: string, maxChars: number): string {
  const chars = [...text]
  return chars.length <= maxChars ? text : `${chars.slice(0, maxChars).join('')}…`
}

function uniquePush(target: string[], value: string): void {
  if (value.length > 0 && !target.includes(value)) target.push(value)
}

function uniqueNonBlank(values: readonly string[]): string[] {
  const result: string[] = []
  for (const value of values) uniquePush(result, value.trim())
  return result
}

function budgetOf(value: number | undefined, fallback: number): number {
  const max = value ?? fallback
  if (!Number.isSafeInteger(max) || max < 1) throw new Error('maxHan must be a positive integer')
  return max
}

/** A Markdown heading, list bullet, ordered marker or quote marker in front of one line. */
const LINE_PREFIX = /^\s*(?:#{1,6}\s+|[-*+]\s+|\d{1,3}[.、．)）]\s*|>\s*)/u

/** @returns The line without Markdown prefixes, keeping interior text unchanged. */
function plainLine(line: string): string {
  let value = line.trim()
  for (;;) {
    const next = value.replace(LINE_PREFIX, '').trim()
    if (next === value || next.length === 0) return value
    value = next
  }
}

/** Separators of one 禁语 cell: 顿号, comma, slash, semicolon or pipe. */
const VOICE_RULE_SEPARATORS = /[、，,/／;；|｜]+/u
/** Rule prefixes a settings line may put in front of a forbidden item. */
const VOICE_RULE_PREFIX = /^(?:禁忌语|禁语|忌语|忌讳|禁说|禁止说|不要说|不会说|从不说|不说|忌)[：:]?\s*/u

/**
 * @param value - A 禁语 cell or one settings line's forbidden list.
 * @returns Each rule once, in text order, without list punctuation or wrapping quotes.
 */
export function splitVoiceRules(value: string): string[] {
  const rules: string[] = []
  for (const part of value.split(VOICE_RULE_SEPARATORS)) {
    let rule = part.trim().replace(VOICE_RULE_PREFIX, '').trim()
    rule = rule.replace(/^[「『“"‘'（(【[]+/u, '').replace(/[」』”"’'）)】\]]+$/u, '').trim()
    rule = rule.replace(/[。！？!?；;，,]+$/u, '').trim()
    uniquePush(rules, rule)
  }
  return rules
}

function profileFromVoiceRow(row: CharacterVoice): VoiceProfile {
  return {
    name: row.name.trim(),
    syntax: row.syntax.trim(),
    lexicon: uniqueNonBlank(row.lexicon),
    addressForProtagonist: row.addressForProtagonist.trim(),
    selfReference: row.selfReference.trim(),
    mannerism: row.mannerism.trim(),
    forbidden: splitVoiceRules(row.forbidden),
    source: 'character-sheet',
  }
}

type VoiceField = 'syntax' | 'lexicon' | 'addressForProtagonist' | 'selfReference' | 'mannerism' | 'forbidden'

/** Markers a free settings line may use. Longer markers are matched first, so 说话方式 never reads as 说话. */
const FALLBACK_FIELDS: readonly { readonly field: VoiceField; readonly markers: readonly string[] }[] = [
  { field: 'forbidden', markers: ['禁忌语', '禁语', '忌语', '忌讳', '禁止说', '从不说', '不会说', '不说'] },
  { field: 'lexicon', markers: ['口头禅', '口头语', '惯用语', '常用语', '常说', '总说', '爱说'] },
  { field: 'syntax', markers: ['说话方式', '说话', '句式', '口吻', '语气', '腔调'] },
  { field: 'selfReference', markers: ['自称'] },
  { field: 'addressForProtagonist', markers: ['称呼主角', '称呼男主', '称呼女主', '称呼他', '称呼她'] },
  { field: 'mannerism', markers: ['习惯动作', '标志动作', '小动作', '身体签'] },
]
const FALLBACK_ALTERNATION = FALLBACK_FIELDS.flatMap(item => item.markers).sort((left, right) => right.length - left.length).join('|')
const HAN_NAME = String.raw`[\u3400-\u4dbf\u4e00-\u9fff]{2,6}`
/** `口头禅（林澜）：来都来了`. */
const MARKER_FIRST = new RegExp(String.raw`^(?<marker>${FALLBACK_ALTERNATION})\s*[（(]\s*(?<name>${HAN_NAME})\s*[）)]\s*[：:，,]?\s*(?<value>.+)$`, 'u')
/** `林澜的口头禅是来都来了` and `林澜说话短促`. */
const NAME_FIRST = new RegExp(String.raw`^(?<name>[\u3400-\u4dbf\u4e00-\u9fff]{2,5}?)\s*(?:的)?\s*(?<marker>${FALLBACK_ALTERNATION})\s*(?:是|为|：|:)?\s*(?<value>.+)$`, 'u')
/** `林澜（守灯人）：说话短促`. */
const NAME_COLON = new RegExp(String.raw`^(?<name>[\u3400-\u4dbf\u4e00-\u9fff]{2,5}?)\s*(?:[（(][^）)]{0,12}[）)])?\s*[：:]\s*(?<marker>${FALLBACK_ALTERNATION})\s*(?:是|为|：|:)?\s*(?<value>.+)$`, 'u')
/** Articles, collectives and role labels that are not character names. */
const NOT_A_NAME = new Set([
  '他们', '她们', '它们', '我们', '你们', '咱们', '大家', '众人', '所有人', '有人', '对方', '自己', '他人', '别人',
  '此人', '那人', '主角', '配角', '反派', '男主', '女主', '旁白', '读者', '一个', '这个', '那个',
  '姓名', '角色', '人物', '人名', '设定',
])

interface MutableProfile {
  name: string
  syntax: string
  lexicon: string[]
  addressForProtagonist: string
  selfReference: string
  mannerism: string
  forbidden: string[]
}

function fallbackField(marker: string): VoiceField | undefined {
  return FALLBACK_FIELDS.find(item => item.markers.includes(marker))?.field
}

/** @returns The value without a leading 是/colon or wrapping quotation marks, clipped to one field. */
function cleanFieldValue(value: string): string {
  let text = value.trim().replace(/^(?:是|为|：|:|，|,)\s*/u, '')
  text = text.replace(/^[「『“"‘']+/u, '').replace(/[」』”"’']+$/u, '')
  return clipChars(text.replace(/[。；;，,、\s]+$/u, '').trim(), MAX_SYNTAX_CHARS)
}

const QUOTED = /[「『“"‘']([^」』”"’']{1,24})[」』”"’']/gu

/** @returns Quoted catchphrases when present, otherwise the listed items. */
function lexiconItems(value: string): string[] {
  const quoted: string[] = []
  for (const match of value.matchAll(QUOTED)) {
    const item = match[1]?.trim()
    if (item !== undefined) uniquePush(quoted, item)
  }
  if (quoted.length > 0) return quoted.slice(0, 4)
  return splitVoiceRules(value).slice(0, 4)
}

function applyFallback(profile: MutableProfile, field: VoiceField, value: string): void {
  if (field === 'lexicon') {
    for (const item of lexiconItems(value)) uniquePush(profile.lexicon, item)
    return
  }
  if (field === 'forbidden') {
    for (const rule of splitVoiceRules(value)) uniquePush(profile.forbidden, rule)
    return
  }
  const text = cleanFieldValue(value)
  if (text.length === 0) return
  if (field === 'syntax' && profile.syntax.length === 0) profile.syntax = text
  if (field === 'addressForProtagonist' && profile.addressForProtagonist.length === 0) profile.addressForProtagonist = text
  if (field === 'selfReference' && profile.selfReference.length === 0) profile.selfReference = text
  if (field === 'mannerism' && profile.mannerism.length === 0) profile.mannerism = text
}

/** @returns The named character and field a settings line states, or null when the line is not a voice rule. */
function fallbackHit(line: string): { readonly name: string; readonly field: VoiceField; readonly value: string } | null {
  for (const pattern of [MARKER_FIRST, NAME_FIRST, NAME_COLON]) {
    const match = pattern.exec(line)
    if (match === null) continue
    const name = match.groups?.name?.trim() ?? ''
    const marker = match.groups?.marker ?? ''
    const value = match.groups?.value ?? ''
    const field = fallbackField(marker)
    if (name.length === 0 || field === undefined || value.trim().length === 0) continue
    if (NOT_A_NAME.has(name)) continue
    return { name, field, value }
  }
  return null
}

/** @param settingsMarkdowns - The brief and every adopted settings document. @returns Profiles read from free text. */
function fallbackVoiceProfiles(settingsMarkdowns: readonly string[]): VoiceProfile[] {
  const profiles = new Map<string, MutableProfile>()
  for (const markdown of settingsMarkdowns) {
    for (const line of markdown.split('\n')) {
      const plain = plainLine(line)
      if (plain.length === 0) continue
      const hit = fallbackHit(plain)
      if (hit === null) continue
      const existing = profiles.get(hit.name)
      const profile = existing ?? { name: hit.name, syntax: '', lexicon: [], addressForProtagonist: '', selfReference: '', mannerism: '', forbidden: [] }
      if (existing === undefined) profiles.set(hit.name, profile)
      applyFallback(profile, hit.field, hit.value)
    }
  }
  return [...profiles.values()].flatMap(profile => profile.syntax.length > 0 || profile.lexicon.length > 0
    || profile.addressForProtagonist.length > 0 || profile.selfReference.length > 0
    || profile.mannerism.length > 0 || profile.forbidden.length > 0
    ? [{
      name: profile.name, syntax: profile.syntax, lexicon: profile.lexicon, addressForProtagonist: profile.addressForProtagonist,
      selfReference: profile.selfReference, mannerism: profile.mannerism, forbidden: profile.forbidden, source: 'settings' as const,
    }]
    : [])
}

/**
 * Build one enforced voice profile per character.
 * The e5/e6 声纹表 wins whenever it parsed. With no card, the same fields are read from labelled lines in the brief
 * or settings Markdown: `林澜的口头禅是“来都来了”`, `韩铁衣禁语：当众示弱`, `苏清鸢自称“属下”`,
 * `沈丹青称呼主角“东家”`.
 * @param settingsMarkdowns - Brief and adopted settings documents, in host order.
 * @param characterSheet - Parsed e5/e6 card. Null, undefined or empty falls back to Markdown.
 */
export function extractVoiceProfiles(settingsMarkdowns: readonly string[], characterSheet?: CharacterSheet | null): VoiceProfile[] {
  const rows = (characterSheet?.voice ?? []).flatMap(row => row.name.trim().length === 0 ? [] : [profileFromVoiceRow(row)])
  return rows.length > 0 ? rows : fallbackVoiceProfiles(settingsMarkdowns)
}

function selectVoiceProfiles(profiles: readonly VoiceProfile[], options: VoiceBriefOptions): VoiceProfile[] {
  const cast = uniqueNonBlank(options.cast ?? [])
  if (cast.length > 0) {
    const byName = new Map(profiles.map(profile => [profile.name, profile]))
    return cast.flatMap(name => {
      const profile = byName.get(name)
      return profile === undefined ? [] : [profile]
    })
  }
  const chapterText = options.chapterText
  if (chapterText !== undefined && chapterText.trim().length > 0) return profiles.filter(profile => chapterText.includes(profile.name))
  return [...profiles]
}

function voiceLine(profile: VoiceProfile, level: number): string {
  const parts: string[] = [profile.name]
  if (level < 3 && profile.syntax.length > 0) parts.push(`句式 ${level >= 2 ? clipChars(profile.syntax, 10) : profile.syntax}`)
  if (level < 4 && profile.lexicon.length > 0) parts.push(`词 ${profile.lexicon.slice(0, level >= 2 ? 1 : level >= 1 ? 2 : 4).join('、')}`)
  if (level < 4 && profile.addressForProtagonist.length > 0) parts.push(`称主角 ${profile.addressForProtagonist}`)
  if (level < 4 && profile.selfReference.length > 0) parts.push(`自称 ${profile.selfReference}`)
  if (level === 0 && profile.mannerism.length > 0) parts.push(`动作 ${profile.mannerism}`)
  if (profile.forbidden.length > 0) parts.push(`禁 ${profile.forbidden.slice(0, level >= 2 ? 1 : 3).join('、')}`)
  return parts.join('｜')
}

/**
 * Format the chapter's cast as one compact voice brief.
 * A profile outside the cast, or outside the chapter text when no cast is given, is omitted. When the full lines
 * exceed the Han budget, optional detail is dropped first, then characters from the end, then the tail is clipped.
 * @param profiles - Profiles from {@link extractVoiceProfiles}.
 * @param options - Cast, chapter text and Han budget.
 * @returns The brief, or an empty string when no profile is selected.
 */
export function formatVoiceBrief(profiles: readonly VoiceProfile[], options: VoiceBriefOptions = {}): string {
  const maxHan = budgetOf(options.maxHan, VOICE_BRIEF_MAX_HAN)
  const selected = selectVoiceProfiles(profiles, options)
  if (selected.length === 0) return ''
  for (let level = 0; level <= 4; level++) {
    const text = selected.map(profile => voiceLine(profile, level)).join('\n')
    if (countHanChars(text) <= maxHan) return text
  }
  const lines = selected.map(profile => voiceLine(profile, 4))
  while (lines.length > 1 && countHanChars(lines.join('\n')) > maxHan) lines.pop()
  return clipHan(lines.join('\n'), maxHan)
}

/** A quoted span of dialogue. A quote never crosses a line. */
const QUOTE = /“([^”\n]*)”|「([^」\n]*)」/gu
const SPEECH_VERB = /^(?:说|道|问|答|喊|叫|吼|笑|低声|沉声|冷笑|叹|嘟囔|嘀咕|开口)/u

interface SpeechSegment {
  /** The quoted words without their quotation marks. */
  readonly text: string
  readonly speaker: string | null
}

/** @returns The nearest known name in front of the quote, else a name directly followed by a speech verb after it. */
function speakerOf(before: string, after: string, names: readonly string[]): string | null {
  let best: { readonly name: string; readonly at: number } | null = null
  for (const name of names) {
    const at = before.lastIndexOf(name)
    if (at < 0) continue
    if (best === null || at > best.at || (at === best.at && name.length > best.name.length)) best = { name, at }
  }
  if (best !== null) return best.name
  for (const name of names) {
    const at = after.indexOf(name)
    if (at < 0 || at > 16) continue
    const tail = after.slice(at + name.length, at + name.length + 6)
    if (SPEECH_VERB.test(tail)) return name
  }
  return null
}

/** @returns Every quoted span in the chapter, with the character it is attributed to. */
function speechSegments(bodyText: string, names: readonly string[]): SpeechSegment[] {
  const segments: SpeechSegment[] = []
  for (const paragraph of bodyText.split(/\n+/u)) {
    for (const match of paragraph.matchAll(QUOTE)) {
      const inner = match[1] ?? match[2] ?? ''
      if (inner.trim().length === 0) continue
      const at = match.index ?? 0
      const speaker = speakerOf(paragraph.slice(0, at), paragraph.slice(at + match[0].length), names)
      segments.push({ text: inner, speaker })
    }
  }
  return segments
}

/** @returns Up to `radius` characters around the match, keeping the match verbatim. */
function excerptAround(text: string, index: number, length: number, radius = 12): string {
  const start = Math.max(0, index - radius)
  const end = Math.min(text.length, index + length + radius)
  const core = `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
  const clipped = clipChars(core, MAX_EXCERPT_CHARS)
  return clipped.includes(text.slice(index, index + length)) ? clipped : text.slice(index, index + length)
}

/** First-person self-reference forms. Second- and third-person pronouns are not self-references and stay out. */
const SELF_FORMS = ['咱们', '我们', '本人', '在下', '属下', '小的', '老子', '俺', '妾身', '小女子', '本座', '朕', '吾', '咱', '我'] as const

/** @returns The self-reference form used instead of the declared one, or null when the declared one is honoured. */
function unexpectedSelfReference(text: string, declared: string): string | null {
  if (text.includes(declared)) return null
  return SELF_FORMS.find(form => form !== declared && text.includes(form)) ?? null
}

/**
 * Check one assembled chapter against the profiles.
 *
 * A forbidden phrase counts only inside dialogue attributed to its character: another character saying the same
 * words, or narration using them, is not a violation. A self-reference or address rule drifts when that character's
 * dialogue uses a different self form, names the protagonist, or borrows another character's address form, and never
 * uses the declared one.
 * @param bodyText - Assembled chapter.
 * @param profiles - Profiles from {@link extractVoiceProfiles}.
 * @param options - Protagonist name and finding cap.
 */
export function checkVoiceViolations(bodyText: string, profiles: readonly VoiceProfile[], options: VoiceCheckOptions = {}): VoiceViolation[] {
  const maxFindings = budgetOf(options.maxFindings, MAX_VOICE_FINDINGS)
  const names = uniqueNonBlank([...profiles.map(profile => profile.name), options.protagonistName ?? ''])
  const segments = speechSegments(bodyText, names)
  const addresses = uniqueNonBlank(profiles.map(profile => profile.addressForProtagonist)).sort((left, right) => right.length - left.length)
  const protagonist = options.protagonistName?.trim() ?? ''
  const violations: VoiceViolation[] = []
  const seen = new Set<string>()
  const push = (violation: VoiceViolation): void => {
    const key = `${violation.kind}\u0000${violation.character}\u0000${violation.phrase}`
    if (seen.has(key) || violations.length >= maxFindings) return
    seen.add(key)
    violations.push(violation)
  }
  const byName = new Map(profiles.map(profile => [profile.name, profile]))
  for (const segment of segments) {
    if (segment.speaker === null) continue
    const profile = byName.get(segment.speaker)
    if (profile === undefined) continue
    for (const rule of profile.forbidden) {
      const at = segment.text.indexOf(rule)
      if (at < 0) continue
      push({ check: VOICE_CHECK, kind: 'forbidden', character: profile.name, phrase: rule, expected: rule, excerpt: excerptAround(segment.text, at, rule.length) })
    }
    const declared = profile.selfReference
    if (declared.length > 0) {
      const other = unexpectedSelfReference(segment.text, declared)
      if (other !== null) {
        const at = segment.text.indexOf(other)
        push({ check: VOICE_CHECK, kind: 'self-reference', character: profile.name, phrase: other, expected: declared, excerpt: excerptAround(segment.text, at, other.length) })
      }
    }
    const address = profile.addressForProtagonist
    if (address.length === 0 || segment.text.includes(address)) continue
    if (protagonist.length > 0 && segment.text.includes(protagonist)) {
      const at = segment.text.indexOf(protagonist)
      push({ check: VOICE_CHECK, kind: 'address', character: profile.name, phrase: protagonist, expected: address, excerpt: excerptAround(segment.text, at, protagonist.length) })
      continue
    }
    const borrowed = addresses.find(item => item !== address && segment.text.includes(item))
    if (borrowed === undefined) continue
    const at = segment.text.indexOf(borrowed)
    push({ check: VOICE_CHECK, kind: 'address', character: profile.name, phrase: borrowed, expected: address, excerpt: excerptAround(segment.text, at, borrowed.length) })
  }
  return violations
}

type KnowledgeKind = 'knows' | 'unknowns' | 'misreads'

interface KnowledgeEntry {
  readonly kind: KnowledgeKind
  readonly name: string
  readonly fact: string
}

interface MutableSecret {
  readonly fact: string
  readonly hiddenFrom: string[]
}

interface LedgerSink {
  readonly names: string[]
  readonly entries: KnowledgeEntry[]
  readonly secrets: MutableSecret[]
}

const KNOWLEDGE_ADVERBS = ['已经', '早就', '早已', '仍然', '一直', '始终', '其实', '并不', '也都', '也', '都', '仍', '还', '却', '并', '则', '就', '已'] as const
/** Predicates in matching order: a negated knowledge verb is checked before the affirmative form it contains. */
const KNOWLEDGE_PREDICATES: readonly { readonly kind: KnowledgeKind; readonly words: readonly string[] }[] = [
  { kind: 'unknowns', words: ['不知道', '不知情', '未察觉', '没察觉', '没有察觉', '从未察觉', '蒙在鼓里', '无从得知', '不知'] },
  { kind: 'misreads', words: ['误以为', '误读', '误解', '错认', '以为'] },
  { kind: 'knows', words: ['知道', '明白', '清楚', '记得', '知晓', '确认'] },
]
const DIRECTIVE_GROUPS: readonly { readonly kind: KnowledgeKind | 'secrets'; readonly markers: readonly string[] }[] = [
  { kind: 'unknowns', markers: ['不知道', '不知情', '未知', '不知', 'unknown'] },
  { kind: 'secrets', markers: ['秘密', '隐瞒', 'secret'] },
  { kind: 'misreads', markers: ['误读', '误以为', '误解', 'misread'] },
  { kind: 'knows', markers: ['知情', '已知', '知道', 'knows', 'know'] },
]
const NAME_LABEL = /(?:主角|姓名|角色|人物|人名|男主|女主)\s*[：:]\s*([\u3400-\u4dbf\u4e00-\u9fff]{2,6})/gu
const FACT_END = /[。！？!?；;\n]/u

function cleanName(value: string): string | null {
  const name = value.trim()
  if (name.length < 2 || name.length > 6) return null
  if (!/^[\u3400-\u4dbf\u4e00-\u9fff]+$/u.test(name)) return null
  return NOT_A_NAME.has(name) ? null : name
}

/** @returns One fact without list punctuation, wrapping quotes or a trailing sentence stop. */
function cleanFact(value: string): string {
  let fact = value.trim().replace(/^[：:，,、；;]+/u, '')
  fact = fact.replace(/^[「『“"‘']+/u, '').replace(/[」』”"’']+$/u, '')
  return clipChars(fact.replace(/[。！？!?；;，,\s]+$/u, '').trim(), MAX_FACT_CHARS)
}

function addName(sink: LedgerSink, value: string): string | null {
  const name = cleanName(value)
  if (name === null || sink.names.includes(name)) return name
  sink.names.push(name)
  return name
}

function addEntry(sink: LedgerSink, kind: KnowledgeKind, name: string, fact: string): void {
  if (fact.length === 0) return
  if (sink.entries.some(entry => entry.kind === kind && entry.name === name && entry.fact === fact)) return
  if (sink.entries.filter(entry => entry.kind === kind && entry.name === name).length >= MAX_ENTRIES_PER_KIND) return
  sink.entries.push({ kind, name, fact })
}

function addSecret(sink: LedgerSink, fact: string, hiddenFrom: readonly string[]): void {
  if (fact.length === 0) return
  const existing = sink.secrets.find(secret => secret.fact === fact)
  if (existing === undefined) sink.secrets.push({ fact, hiddenFrom: uniqueNonBlank(hiddenFrom) })
  else for (const name of hiddenFrom) uniquePush(existing.hiddenFrom, name.trim())
}

/** @returns The predicate at `index`, after at most three adverbs such as 也/已经/仍. */
function predicateAt(text: string, index: number): { readonly kind: KnowledgeKind; readonly end: number } | null {
  let at = index
  for (let step = 0; step < 3; step++) {
    const adverb = KNOWLEDGE_ADVERBS.find(item => text.startsWith(item, at))
    if (adverb === undefined) break
    at += adverb.length
  }
  for (const group of KNOWLEDGE_PREDICATES) {
    const word = [...group.words].sort((left, right) => right.length - left.length).find(item => text.startsWith(item, at))
    if (word !== undefined) return { kind: group.kind, end: at + word.length }
  }
  return null
}

/** @returns The clause after a predicate up to the next sentence stop. */
function factAfter(text: string, index: number): string {
  let end = index
  while (end < text.length && !FACT_END.test(text[end]!)) end += 1
  return cleanFact(text.slice(index, end))
}

function scanKnowledgeSentence(text: string, sink: LedgerSink): void {
  const names = [...sink.names].sort((left, right) => right.length - left.length || sink.names.indexOf(left) - sink.names.indexOf(right))
  if (names.length === 0) return
  let index = 0
  while (index < text.length) {
    const name = names.find(item => text.startsWith(item, index))
    if (name === undefined) {
      index += 1
      continue
    }
    const hit = predicateAt(text, index + name.length)
    if (hit === null) {
      index += name.length
      continue
    }
    const fact = factAfter(text, hit.end)
    addEntry(sink, hit.kind, name, fact)
    if (hit.kind === 'unknowns') addSecret(sink, fact, [name])
    index = hit.end
  }
}

function startsWithLoose(text: string, marker: string): boolean {
  return text.slice(0, marker.length).toLowerCase() === marker.toLowerCase()
}

interface Directive {
  readonly kind: KnowledgeKind | 'secrets'
  readonly name: string | null
  readonly fact: string
}

/** @returns The labelled knowledge directive one line states, or null. */
function parseDirective(line: string): Directive | null {
  for (const group of DIRECTIVE_GROUPS) {
    const marker = [...group.markers].sort((left, right) => right.length - left.length).find(item => startsWithLoose(line, item))
    if (marker === undefined) continue
    let rest = line.slice(marker.length)
    let name: string | null = null
    const bracket = /^\s*[（(]\s*([^）)]{1,10})\s*[）)]\s*/u.exec(rest)
    if (bracket !== null) {
      name = cleanName(bracket[1] ?? '')
      rest = rest.slice(bracket[0].length)
    }
    rest = rest.replace(/^[：:，,、\s]+/u, '')
    if (name === null) {
      const bar = /^([^｜|：:，。！？!?\s]{1,10})\s*[｜|]\s*(.+)$/u.exec(rest)
      const colon = bar === null ? /^([^：:，。！？!?\s]{1,10})\s*[：:]\s*(.+)$/u.exec(rest) : null
      const split = bar ?? colon
      if (split !== null) {
        const candidate = cleanName(split[1] ?? '')
        if (candidate !== null) {
          name = candidate
          rest = split[2] ?? ''
        }
      }
    }
    const fact = cleanFact(rest)
    if (fact.length > 0) return { kind: group.kind, name, fact }
  }
  return null
}

function applyDirective(directive: Directive, sink: LedgerSink): void {
  if (directive.kind === 'secrets') {
    if (directive.name === null) addSecret(sink, directive.fact, [])
    else {
      addName(sink, directive.name)
      addSecret(sink, directive.fact, [directive.name])
    }
    return
  }
  if (directive.name === null) {
    scanKnowledgeSentence(directive.fact, sink)
    return
  }
  const name = addName(sink, directive.name) ?? directive.name
  addEntry(sink, directive.kind, name, directive.fact)
  if (directive.kind === 'unknowns') addSecret(sink, directive.fact, [name])
}

function scanKnowledgeText(text: string, sink: LedgerSink): void {
  for (const line of text.split('\n')) {
    const plain = plainLine(line)
    if (plain.length === 0) continue
    const directive = parseDirective(plain)
    if (directive !== null) applyDirective(directive, sink)
    else scanKnowledgeSentence(plain, sink)
  }
}

/** @returns The strings of one stored continuity snapshot worth scanning. An unreadable value is scanned as text. */
function snapshotLines(snapshot: string): string[] {
  const trimmed = snapshot.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return trimmed.length === 0 ? [] : [snapshot]
  let parsed: unknown
  try { parsed = JSON.parse(trimmed) } catch { return [snapshot] }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return []
  const record = parsed as Record<string, unknown>
  const lines: string[] = []
  const statuses = Array.isArray(record.characterStatus) ? record.characterStatus : []
  for (const item of statuses) {
    if (item === null || typeof item !== 'object') continue
    const name = (item as { name?: unknown }).name
    const status = (item as { status?: unknown }).status
    if (typeof name !== 'string' || typeof status !== 'string') continue
    const trimmedName = name.trim()
    const trimmedStatus = status.trim()
    if (trimmedName.length === 0 || trimmedStatus.length === 0) continue
    lines.push(trimmedStatus.includes(trimmedName) ? trimmedStatus : `${trimmedName}${trimmedStatus}`)
  }
  for (const key of ['unrecoveredForeshadowing', 'usedPlotBridges'] as const) {
    const list = record[key]
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (item === null || typeof item !== 'object') continue
      const note = (item as { note?: unknown }).note
      if (typeof note === 'string' && note.trim().length > 0) lines.push(note.trim())
    }
  }
  const plants = Array.isArray(record.plants) ? record.plants : []
  for (const item of plants) {
    if (item === null || typeof item !== 'object') continue
    const text = (item as { text?: unknown }).text
    if (typeof text === 'string' && text.trim().length > 0) lines.push(text.trim())
  }
  const summary = record.summary
  if (typeof summary === 'string' && summary.trim().length > 0) lines.push(summary.trim())
  return lines
}

function factsOf(sink: LedgerSink, name: string, kind: KnowledgeKind): string[] {
  return sink.entries.filter(entry => entry.kind === kind && entry.name === name).map(entry => entry.fact)
}

/**
 * Build the chapter's cognition ledger from stored text.
 *
 * A line states knowledge with a label and a character: `不知（韩铁衣）：林澜的系统是残本`,
 * `知情｜林澜｜系统会反噬`, or `误读（韩铁衣）：林澜只是账房`. A plain sentence states the same thing when a known
 * character is immediately followed by the predicate: `韩铁衣一直不知道林澜是内应` or `林澜明白账本被改过`.
 * Continuity snapshots contribute `characterStatus` states, unrecovered notes, bridges and plant texts.
 * @param input - Brief, settings, snapshots, known names and the chapter's viewpoint.
 */
export function buildCognitionLedger(input: CognitionLedgerInput): CognitionLedger {
  const texts: string[] = []
  if (input.briefText !== undefined && input.briefText.trim().length > 0) texts.push(input.briefText)
  for (const text of input.settingsTexts ?? []) if (text.trim().length > 0) texts.push(text)
  const snapshotTexts = (input.snapshots ?? []).flatMap(snapshotLines)
  const sink: LedgerSink = { names: [], entries: [], secrets: [] }
  for (const name of input.characters ?? []) addName(sink, name)
  for (const name of discoverNames([...texts, ...snapshotTexts])) addName(sink, name)
  for (const text of [...texts, ...snapshotTexts]) scanKnowledgeText(text, sink)
  const named = [...sink.names]
  const boundaries = named.flatMap(name => {
    const knows = factsOf(sink, name, 'knows')
    const unknowns = factsOf(sink, name, 'unknowns')
    const secrets = sink.secrets
      .filter(secret => secret.hiddenFrom.includes(name) || secret.hiddenFrom.length === 0)
      .map(secret => secret.fact)
      .filter(fact => !unknowns.includes(fact))
    const misreads = factsOf(sink, name, 'misreads')
    if (knows.length === 0 && unknowns.length === 0 && secrets.length === 0 && misreads.length === 0) return []
    return [{ name, knows, unknowns, secrets, misreads }]
  })
  const secrets = sink.secrets.map(secret => ({
    fact: secret.fact,
    hiddenFrom: secret.hiddenFrom.length === 0 ? [...named] : [...secret.hiddenFrom],
    holders: named.filter(name => sink.entries.some(entry => entry.kind === 'knows' && entry.name === name && entry.fact === secret.fact)),
  }))
  const pov = input.povCharacter?.trim() ?? ''
  return { povCharacter: pov.length > 0 ? pov : null, boundaries, secrets }
}

/** @returns Names introduced by a 主角/姓名/角色/人物 label anywhere in the given texts. */
function discoverNames(texts: readonly string[]): string[] {
  const names: string[] = []
  for (const text of texts) {
    for (const match of text.matchAll(NAME_LABEL)) {
      const name = match[1]?.trim()
      if (name !== undefined) uniquePush(names, name)
    }
  }
  return names
}

function cognitionLine(boundary: CognitionBoundary, level: number): string {
  const parts: string[] = [boundary.name]
  if (level < 2 && boundary.knows.length > 0) parts.push(`知 ${boundary.knows.slice(0, level === 0 ? 3 : 2).join('、')}`)
  if (boundary.unknowns.length > 0) parts.push(`不知 ${boundary.unknowns.slice(0, level >= 3 ? 1 : level === 0 ? 3 : 2).join('、')}`)
  if (boundary.misreads.length > 0) parts.push(`误读 ${boundary.misreads.slice(0, level >= 3 ? 1 : 2).join('、')}`)
  if (level < 3 && boundary.secrets.length > 0) parts.push(`密 ${boundary.secrets.slice(0, level === 0 ? 2 : 1).join('、')}`)
  return parts.join('｜')
}

/**
 * Format the cast's knowledge boundaries as one compact brief.
 * @param ledger - Ledger from {@link buildCognitionLedger}.
 * @param options - Cast and Han budget.
 * @returns The brief, or an empty string when the ledger has no boundary.
 */
export function formatCognitionBrief(ledger: CognitionLedger, options: CognitionBriefOptions = {}): string {
  const maxHan = budgetOf(options.maxHan, COGNITION_BRIEF_MAX_HAN)
  const cast = uniqueNonBlank(options.cast ?? [])
  const byName = new Map(ledger.boundaries.map(boundary => [boundary.name, boundary]))
  const selected = cast.length > 0
    ? cast.flatMap(name => {
      const boundary = byName.get(name)
      return boundary === undefined ? [] : [boundary]
    })
    : [...ledger.boundaries]
  if (selected.length === 0) return ''
  const header = ledger.povCharacter === null ? '【认知边界】' : `【认知边界】视角=${ledger.povCharacter}`
  for (let level = 0; level <= 3; level++) {
    const text = [header, ...selected.map(boundary => cognitionLine(boundary, level))].join('\n')
    if (countHanChars(text) <= maxHan) return text
  }
  const lines = [header, ...selected.map(boundary => cognitionLine(boundary, 3))]
  while (lines.length > 2 && countHanChars(lines.join('\n')) > maxHan) lines.pop()
  return clipHan(lines.join('\n'), maxHan)
}

/** Sentence starters a narrator uses to explain a misunderstanding the viewpoint cannot see. */
const IRONY_MARKERS = [
  '其实他们误会了', '其实大家误会了', '其实大家都误会了', '其实众人误会了', '其实所有人都误会了',
  '众人不知他其实', '众人不知她其实', '众人不知道他其实', '众人不知道她其实', '众人并不知道',
  '他们并不知道', '她们并不知道', '殊不知', '没人知道他其实', '没人知道她其实',
  '谁也不知道他其实', '谁也不知道她其实', '所有人都以为', '众人皆以为', '大家都没看出来',
] as const

const KEYWORD_SPLIT = /[的地得了着过是在会把被让他她它们并也就都又还和与及或而但，。；：、！？!?;:,\s]/u
const FACT_STOPWORDS = new Set(['知道', '不知', '秘密', '真相', '事情', '这件事', '那些', '这些', '什么', '怎么', '自己', '其实', '已经', '他们', '她们', '我们', '你们'])

/** @returns Content words of a fact, without its punctuation, function characters and character names. */
function factKeywords(fact: string, names: readonly string[]): string[] {
  const keywords: string[] = []
  for (const run of fact.split(KEYWORD_SPLIT)) {
    const word = run.trim()
    if (word.length < 2 || names.includes(word) || FACT_STOPWORDS.has(word)) continue
    uniquePush(keywords, word)
    if (keywords.length >= 4) break
  }
  return keywords
}

/** @returns Where a dialogue line states the fact, or null when it does not. */
function factHit(text: string, fact: string, names: readonly string[]): { readonly index: number; readonly length: number } | null {
  const exact = text.indexOf(fact)
  if (exact >= 0) return { index: exact, length: fact.length }
  const keywords = factKeywords(fact, names)
  if (keywords.length === 0) return null
  const hits = keywords.flatMap(keyword => {
    const at = text.indexOf(keyword)
    return at < 0 ? [] : [{ keyword, at }]
  })
  const needed = keywords.length >= 3 ? 2 : keywords.length
  if (hits.length < needed) return null
  const first = [...hits].sort((left, right) => left.at - right.at)[0]!
  return { index: first.at, length: first.keyword.length }
}

/**
 * Check one assembled chapter against the ledger.
 *
 * A non-viewpoint character whose dialogue states a fact marked unknown to them is a leak. A narrator sentence that
 * explains the misunderstanding ("其实他们误会了", "众人不知他其实…") is a leak only when a viewpoint is named, so a
 * chapter with no named viewpoint is never refused for it. Findings are advisory and never decide application.
 * @param bodyText - Assembled chapter.
 * @param ledger - Ledger from {@link buildCognitionLedger}.
 * @param povCharacter - The chapter's viewpoint. Null falls back to the ledger's own value.
 */
export function checkCognitionLeaks(bodyText: string, ledger: CognitionLedger, povCharacter: string | null): CognitionLeak[] {
  const pov = povCharacter?.trim() ?? ledger.povCharacter ?? ''
  const names = uniqueNonBlank([...ledger.boundaries.map(boundary => boundary.name), pov])
  const segments = speechSegments(bodyText, names)
  const leaks: CognitionLeak[] = []
  const seen = new Set<string>()
  const push = (leak: CognitionLeak): void => {
    const key = `${leak.kind}\u0000${leak.character ?? ''}\u0000${leak.fact}`
    if (seen.has(key) || leaks.length >= MAX_COGNITION_FINDINGS) return
    seen.add(key)
    leaks.push(leak)
  }
  for (const boundary of ledger.boundaries) {
    if (pov.length > 0 && boundary.name === pov) continue
    for (const segment of segments) {
      if (segment.speaker !== boundary.name) continue
      for (const fact of uniqueNonBlank([...boundary.unknowns, ...boundary.secrets])) {
        const hit = factHit(segment.text, fact, names)
        if (hit === null) continue
        push({ check: COGNITION_CHECK, kind: 'secret', character: boundary.name, fact, excerpt: excerptAround(segment.text, hit.index, hit.length) })
      }
    }
  }
  if (pov.length > 0) {
    const narration = narrationOf(bodyText)
    for (const marker of IRONY_MARKERS) {
      const at = narration.indexOf(marker)
      if (at < 0) continue
      const excerpt = excerptAround(narration, at, marker.length).replace(/\s+/gu, ' ').trim()
      push({ check: COGNITION_CHECK, kind: 'narrator-irony', character: null, fact: marker, excerpt })
    }
  }
  return leaks
}
