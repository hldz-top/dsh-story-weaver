/**
 * Deterministic, zero-token writing gates.
 *
 * These helpers run on the host alone: they make no model call, read no clock and keep no state between calls. The
 * runner uses them as evidence around a stage request. An outline that cannot carry the configured chapter size is
 * sent back with scene guidance, a body that copies an earlier chapter is returned for repair, a known character the
 * chapter never planned is reported before it spoils a later arc, and an author-mandated catchphrase is masked out of
 * the AI-tone scan so an intentional quirk is never counted as an AI-tone defect.
 *
 * Every gate is a pure function of its arguments. The same text and the same limits always produce the same report,
 * which keeps resumed runs and review evidence reproducible.
 */

/** One chapter-outline scene the capacity gate reads. Extra outline fields are ignored. */
export interface OutlineCapacityScene {
  /** Outline scene identity, copied into {@link OutlineCapacityReport.thinSceneIds} when the scene is too sparse. */
  readonly id: string
  /** What the scene is for. */
  readonly purpose?: string
  /** The scene action: the protagonist's intent, the resistance and the change of situation. */
  readonly action?: string
  /** Optional concrete beats planned for the scene. */
  readonly beats?: readonly string[]
  /** Obligations the scene promises to fulfil. */
  readonly obligationIds?: readonly string[]
}

/** The part of a chapter outline the capacity gate reads. */
export interface OutlineCapacityOutline {
  readonly scenes: readonly OutlineCapacityScene[]
  readonly obligations?: readonly { readonly id: string }[]
}

/** Chapter bounds owned by host configuration. Only the minimum decides whether an outline is too thin. */
export interface OutlineCapacityLimits {
  readonly minChapterWords: number
  readonly maxChapterWords?: number
}

/** Deterministic capacity estimate for one chapter outline, before any body is generated. */
export interface OutlineCapacityReport {
  /** Whether the plan can realistically reach the configured chapter minimum. */
  readonly ok: boolean
  /** Conservative estimate of the words the stated scenes and obligations can carry. */
  readonly estimatedMinWords: number
  /** Generous estimate of the same plan, after natural scene expansion. */
  readonly estimatedMaxWords: number
  /** Scenes that state too little purpose and action to become a full chapter scene. */
  readonly thinSceneIds: readonly string[]
  /** Actionable guidance for a thin outline; null when the plan is adequate. */
  readonly warning: string | null
}

/** Words one scene can carry before any stated detail is counted. */
const SCENE_BASE_WORDS = 400
/** Words one character of stated purpose or action is treated as being able to expand into. */
const DETAIL_WORDS_PER_CHAR = 7
/** Words one planned obligation adds to the chapter. */
const OBLIGATION_WORDS = 120
/** Words one stated beat adds to its scene. */
const BEAT_WORDS = 120
/** A scene whose stated purpose, action and beats are shorter than this has not planned a full scene. */
const THIN_SCENE_DETAIL_CHARS = 40
/**
 * Below this chapter target a one-scene plan is legitimate, so the structural thin-plan rule does not apply.
 * A single sparse scene can still fail the word estimate above the floor, which is the ordinary capacity failure.
 */
const MINIMAL_PLAN_WORD_FLOOR = 2_000
/** Generous expansion of the conservative estimate. */
const SCENE_MAX_FACTOR = 1.35

/**
 * Estimate whether a chapter outline's scenes can support the chapter minimum.
 * The estimate counts each scene's base capacity plus its stated purpose, action and beat detail, and adds one
 * chapter-level budget per planned obligation. A plan is also flagged when it has no scene, or when a chapter-length
 * target is planned with a single sparse scene and at most one obligation: that plan has no second location, conflict
 * or beat to reach the minimum, whatever its wording.
 * @param outline - The chapter plan, after host admission of its shape.
 * @param limits - The run's chapter bounds.
 * @returns The capacity report with the thin scene ids and actionable warning.
 * @throws RangeError when the minimum is not a finite nonnegative number, or the maximum is below it.
 */
export function evaluateOutlineCapacity(outline: OutlineCapacityOutline, limits: OutlineCapacityLimits): OutlineCapacityReport {
  const minChapterWords = limits.minChapterWords
  if (!Number.isFinite(minChapterWords) || minChapterWords < 0) throw new RangeError('minChapterWords must be a finite nonnegative number')
  if (limits.maxChapterWords !== undefined && (!Number.isFinite(limits.maxChapterWords) || limits.maxChapterWords < minChapterWords)) {
    throw new RangeError('maxChapterWords must be a finite number not below minChapterWords')
  }
  const scenes = outline.scenes
  const obligations = outline.obligations?.length ?? 0
  const thinSceneIds = scenes.filter(scene => detailChars(scene) < THIN_SCENE_DETAIL_CHARS).map(scene => scene.id)
  let sceneMinWords = 0
  let sceneMaxWords = 0
  for (const scene of scenes) {
    const detail = detailChars(scene)
    const beats = scene.beats?.length ?? 0
    const planned = SCENE_BASE_WORDS + DETAIL_WORDS_PER_CHAR * detail + BEAT_WORDS * beats
    sceneMinWords += planned
    sceneMaxWords += Math.ceil(planned * SCENE_MAX_FACTOR)
  }
  const estimatedMinWords = sceneMinWords + OBLIGATION_WORDS * obligations
  const estimatedMaxWords = sceneMaxWords + OBLIGATION_WORDS * obligations
  const estimateOk = estimatedMinWords >= minChapterWords
  const minimalPlan = minChapterWords >= MINIMAL_PLAN_WORD_FLOOR && scenes.length <= 1
    && (scenes.length === 0 || thinSceneIds.length === scenes.length)
    && obligations <= 1
  const ok = estimateOk && !minimalPlan
  return { ok, estimatedMinWords, estimatedMaxWords, thinSceneIds, warning: ok ? null : capacityWarning({ scenes, thinSceneIds, estimatedMinWords, estimatedMaxWords, limits, minimalPlan }) }
}

/** @returns The number of stated characters in one scene's purpose, action and beats. */
function detailChars(scene: OutlineCapacityScene): number {
  return codePoints(scene.purpose ?? '').length + codePoints(scene.action ?? '').length
    + (scene.beats ?? []).reduce((total, beat) => total + codePoints(beat).length, 0)
}

/** @returns The actionable wording a thin outline receives before its body is written. */
function capacityWarning(input: {
  readonly scenes: readonly OutlineCapacityScene[]
  readonly thinSceneIds: readonly string[]
  readonly estimatedMinWords: number
  readonly estimatedMaxWords: number
  readonly limits: OutlineCapacityLimits
  readonly minimalPlan: boolean
}): string {
  const target = input.limits.maxChapterWords === undefined
    ? `${input.limits.minChapterWords} words`
    : `${input.limits.minChapterWords}–${input.limits.maxChapterWords} words`
  const estimate = `the stated scenes support about ${input.estimatedMinWords}–${input.estimatedMaxWords} words`
  const lead = input.scenes.length === 0
    ? `Chapter outline has no scenes, but the chapter target is ${target}`
    : `Chapter outline is too thin for the ${target} chapter target: it plans ${input.scenes.length} scene${input.scenes.length === 1 ? '' : 's'} and ${estimate}`
  const thin = input.thinSceneIds.length === 0
    ? ''
    : ` Thin scenes: ${input.thinSceneIds.join(', ')}.`
  const fix = input.minimalPlan
    ? ' Split the chapter into 2–4 substantial scenes, and give each scene a concrete external action, at least one blocked attempt and the obligations it must land.'
    : ' Expand each thin scene with concrete external action, at least one blocked attempt, interior push and pull, and the obligations it must land; add scenes when the plan still cannot reach the minimum.'
  return `${lead}.${thin}${fix} Plan the missing capacity now, before the body is generated.`
}

/** Cross-chapter repetition evidence for one body against earlier applied chapters. */
export interface CrossChapterRepetitionReport {
  /** Distinct normalized shingles that also occur in an earlier chapter; capped for prompt size. */
  readonly repeatedShingles: readonly string[]
  /** Share of this body's shingle positions that repeat a passage from an earlier chapter, 0–1. */
  readonly overlapRatio: number
  /** 1-based positions in the supplied prior chapter list that share a repeated shingle. */
  readonly matchedChapters: readonly number[]
  /** Whether the repetition is clear copy-paste and the body should be repaired. */
  readonly blocked: boolean
  /** Deterministic one-line explanation of the finding. */
  readonly summary: string
}

/** Tunable bounds of the cross-chapter gate. The defaults are the release rules. */
export interface CrossChapterRepetitionOptions {
  /** How many prior chapters are compared; the most recent are used. Default 10. */
  readonly window?: number
  /** Normalized characters per shingle. Default 8. */
  readonly shingleSize?: number
  /** Blocked when this share of the body's shingles repeats earlier narration. Default 0.08. */
  readonly overlapThreshold?: number
  /** Blocked when one contiguous repeated span is at least this many characters. Default 28. */
  readonly minRepeatSpan?: number
}

/** Prior applied chapters compared by the runner. */
export const CROSS_CHAPTER_WINDOW = 10
/** Normalized characters per repetition shingle. */
export const CROSS_CHAPTER_SHINGLE_SIZE = 8
/** Share of shingle positions that blocks a body. */
export const CROSS_CHAPTER_OVERLAP_THRESHOLD = 0.08
/** One contiguous repeated span of at least this many characters blocks a body. */
export const CROSS_CHAPTER_MIN_SPAN = 28
/** Reported repeated shingles are capped so one fully copied chapter cannot flood the review prompt. */
const MAX_REPORTED_SHINGLES = 24
/** Placeholder used for masked whitelist phrases: one neutral non-Han character per original UTF-16 unit. */
const WHITELIST_PLACEHOLDER = '○'

/**
 * Detect copy-paste narration across a chapter body and earlier chapters.
 *
 * The gate scans narration only (dialogue and panel lines are removed), keeps Han characters, letters and digits, and
 * drops whitespace, punctuation and symbols. It compares 8-character shingles with the most recent `window` applied
 * chapters. A shingle counts only when it is rare BOTH here and in the earlier chapter (one occurrence each): a
 * character name or setting term that recurs throughout every chapter, and a template sentence that repeats inside the
 * chapter, are normal writing, not copy-paste, and never block on their own. What remains is a verbatim passage that
 * exists once here and once earlier. The gate blocks when that repeated volume reaches `overlapThreshold` of the body or
 * when one contiguous repeated span reaches `minRepeatSpan` characters.
 * @param bodyText - The assembled candidate chapter.
 * @param priorChapterTexts - Earlier chapter bodies, oldest first. Only the last `window` are compared.
 * @param options - Window, shingle size and the two blocking bounds.
 * @returns The repeated shingles, overlap ratio, matched prior positions and whether to repair.
 * @throws RangeError when an option is outside its supported range.
 */
export function detectCrossChapterRepetition(bodyText: string, priorChapterTexts: readonly string[], options: CrossChapterRepetitionOptions = {}): CrossChapterRepetitionReport {
  const window = integerOption('window', options.window, CROSS_CHAPTER_WINDOW, 1)
  const shingleSize = integerOption('shingleSize', options.shingleSize, CROSS_CHAPTER_SHINGLE_SIZE, 2)
  const overlapThreshold = numberOption('overlapThreshold', options.overlapThreshold, CROSS_CHAPTER_OVERLAP_THRESHOLD, 0)
  const minRepeatSpan = integerOption('minRepeatSpan', options.minRepeatSpan, CROSS_CHAPTER_MIN_SPAN, shingleSize)
  const current = gateCharacters(bodyText)
  const supplied = priorChapterTexts.map(gateCharacters)
  const firstCompared = Math.max(0, supplied.length - window)
  const priors = supplied.slice(firstCompared)
  if (current.length < shingleSize || priors.length === 0) {
    return {
      repeatedShingles: [], overlapRatio: 0, matchedChapters: [],
      blocked: false,
      summary: priors.length === 0
        ? 'No earlier chapter body is available, so cross-chapter repetition is not measurable.'
        : `The chapter narration is shorter than ${shingleSize} characters, so cross-chapter repetition is not measurable.`,
    }
  }
  const currentShingles = shinglesOf(current, shingleSize)
  const currentCounts = countsOf(currentShingles)
  const priorCounts = priors.map(chars => countsOf(shinglesOf(chars, shingleSize)))
  const qualifying = new Set<number>()
  for (let index = 0; index < currentShingles.length; index++) {
    const shingle = currentShingles[index]!
    if (currentCounts.get(shingle) !== 1) continue
    if (!priorCounts.some(counts => counts.get(shingle) === 1)) continue
    qualifying.add(index)
  }
  const longestSpan = longestRun(qualifying, shingleSize)
  const overlapRatio = Math.round(qualifying.size / Math.max(1, currentShingles.length) * 10_000) / 10_000
  // Every qualifying shingle decides which prior chapters matched; only the reported examples are capped.
  const qualifyingShingles = new Set([...qualifying].map(index => currentShingles[index]!))
  const repeatedShingles: string[] = []
  const reported = new Set<string>()
  for (const index of [...qualifying].sort((left, right) => left - right)) {
    const shingle = currentShingles[index]!
    if (reported.has(shingle)) continue
    reported.add(shingle)
    repeatedShingles.push(shingle)
    if (repeatedShingles.length === MAX_REPORTED_SHINGLES) break
  }
  const matchedChapters = priorCounts.flatMap((counts, offset) => [...qualifyingShingles].some(shingle => counts.get(shingle) === 1) ? [firstCompared + offset + 1] : [])
  const blocked = overlapRatio >= overlapThreshold || longestSpan >= minRepeatSpan
  return {
    repeatedShingles, overlapRatio, matchedChapters, blocked,
    summary: repetitionSummary({ blocked, overlapRatio, longestSpan, matchedChapters, overlapThreshold, minRepeatSpan, shingleSize }),
  }
}

/** @returns The one-line evidence summary. */
function repetitionSummary(input: {
  readonly blocked: boolean
  readonly overlapRatio: number
  readonly longestSpan: number
  readonly matchedChapters: readonly number[]
  readonly overlapThreshold: number
  readonly minRepeatSpan: number
  readonly shingleSize: number
}): string {
  const share = `${(input.overlapRatio * 100).toFixed(1)}%`
  const chapters = input.matchedChapters.length === 0 ? 'no earlier chapter' : `chapter${input.matchedChapters.length === 1 ? '' : 's'} ${input.matchedChapters.join(', ')}`
  const measure = `${share} of normalized ${input.shingleSize}-character shingle positions repeat passages from ${chapters}; longest contiguous repeated span ${input.longestSpan} characters`
  return `${input.blocked ? 'Blocking cross-chapter repetition' : 'No blocking cross-chapter repetition'}: ${measure} (limits ${(input.overlapThreshold * 100).toFixed(0)}% and ${input.minRepeatSpan} characters).`
}

/** Known-character appearance outside the chapter's declared cast and outline. */
export interface UncastLeakReport {
  /** Known characters that appear in the body without being cast or planned. */
  readonly leakedNames: readonly string[]
  /** Actionable note naming the leaked characters; null when there is none. */
  readonly warning: string | null
}

/** Names shorter than this are not treated as character identities. */
export const MIN_ROSTER_NAME_LENGTH = 2
/** A name mentioned this many times is an appearance, not an incidental word. */
const UNCAST_MENTION_LIMIT = 2

/**
 * Detect a known character who appears in a chapter it was never meant to appear in.
 *
 * The roster comes from the adopted settings or book outline. A name is exempt when the chapter declares it in its
 * cast, or when the chapter outline itself names it: that outline is the chapter's plan, so the appearance is planned.
 * A remaining name leaks when the body mentions it at least twice, or when it is used as a dialogue speaker in one
 * place, because either is a real appearance rather than a coincidental substring.
 * @param bodyText - The assembled candidate chapter.
 * @param knownRoster - Known character names. Names shorter than {@link MIN_ROSTER_NAME_LENGTH} are ignored.
 * @param chapterCast - Names the chapter declares as present.
 * @param outlineText - The chapter outline text, searched for planned mentions.
 * @returns The leaked names and an actionable warning.
 */
export function detectUncastLeaks(bodyText: string, knownRoster: readonly string[], chapterCast: readonly string[], outlineText: string): UncastLeakReport {
  const cast = new Set(chapterCast.map(name => name.trim()).filter(name => name.length > 0))
  const roster = [...new Set(knownRoster.map(name => name.trim())
    .filter(name => codePoints(name).length >= MIN_ROSTER_NAME_LENGTH && !cast.has(name)))]
  const leaked: string[] = []
  const details: string[] = []
  for (const name of roster) {
    if (outlineText.includes(name)) continue
    const mentions = mentionCount(bodyText, name)
    const speaker = isDialogueSpeaker(bodyText, name)
    if (mentions < UNCAST_MENTION_LIMIT && !speaker) continue
    leaked.push(name)
    details.push(speaker && mentions < UNCAST_MENTION_LIMIT ? `${name} (dialogue attribution)` : `${name} (${mentions} mentions)`)
  }
  if (leaked.length === 0) return { leakedNames: [], warning: null }
  const single = leaked.length === 1
  const lead = single
    ? `A known character appears in the body outside this chapter's plan: ${details.join('; ')}. It is not in this chapter's cast and is not named in its outline, so its appearance can spoil a later arc.`
    : `Known characters appear in the body outside this chapter's plan: ${details.join('; ')}. They are not in this chapter's cast and are not named in its outline, so their appearance can spoil a later arc.`
  return { leakedNames: leaked, warning: `${lead} ${single ? 'Remove it' : 'Remove them'}, or schedule ${single ? 'its' : 'their'} first appearance in the chapter that plans it.` }
}

/** @returns How many times `name` occurs in `text`, counting non-overlapping occurrences. */
function mentionCount(text: string, name: string): number {
  let count = 0
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + name.length)) count++
  return count
}

/**
 * @param text - Chapter text.
 * @param name - Known character.
 * @returns Whether the name is attributed a spoken line at least once, either by a speech verb or by a colon
 * followed by an opening quote.
 */
function isDialogueSpeaker(text: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  const verb = String.raw`(?:说道|问道|答道|喊道|叫道|笑道|叹道|应道|低声道|开口道|回答道|反问道|说|问|答|喊|叫|笑|叹|开口|回答|反问)`
  const pattern = new RegExp(`${escaped}[^。！？\\n」”]{0,6}${verb}|${escaped}\\s*[：:][\\s]*[「“]`, 'u')
  return pattern.test(text)
}

/** Section markers an author uses for an intentional recurring expression. */
const WHITELIST_MARKERS: readonly string[] = ['口头禅', '高频梗', '保留表达', '白名单']
/** Quoted motifs under one of {@link WHITELIST_MARKERS}: 「」, “”, 『』, "", ‘’ and ''. */
const QUOTED_MOTIF = /「([^」\n]{2,60})」|“([^”\n]{2,60})”|『([^』\n]{2,60})』|"([^"\n]{2,60})"|‘([^’\n]{2,60})’|'([^'\n]{2,60})'/gu

/**
 * Extract the recurring phrases an author explicitly wants kept.
 *
 * A creative brief or a settings dimension declares them under one of 口头禅, 高频梗, 保留表达 or 白名单, quoted as
 * 「…」, “…” or an equivalent pair. The section runs from that line to the next blank line or Markdown heading, so an
 * unrelated quotation elsewhere in the brief is not treated as a motif. The deployment may also add phrases explicitly;
 * those are taken verbatim from the configured list.
 * @param texts - Creative brief and settings texts, in reading order.
 * @param configured - Optional deployment list of exact phrases to keep.
 * @returns Distinct phrases in first-seen order.
 */
export function extractStyleWhitelist(texts: readonly string[], configured: readonly string[] = []): string[] {
  const found: string[] = []
  const seen = new Set<string>()
  for (const text of texts) {
    let active = false
    let sawPhrase = false
    for (const line of text.split('\n')) {
      const trimmed = line.trim()
      const marked = WHITELIST_MARKERS.some(marker => trimmed.includes(marker))
      if (marked) {
        active = true
        sawPhrase = false
      } else if (active && (trimmed.length === 0 ? sawPhrase : /^#{1,6}\s/u.test(trimmed))) {
        // A blank line closes a section that already produced phrases; headings always close the previous section.
        active = false
      }
      if (!active) continue
      for (const match of trimmed.matchAll(QUOTED_MOTIF)) {
        const phrase = match.slice(1).find(value => value !== undefined)?.trim()
        if (phrase === undefined || phrase.length === 0 || seen.has(phrase)) continue
        seen.add(phrase)
        found.push(phrase)
        sawPhrase = true
      }
    }
  }
  for (const item of configured) {
    const phrase = item.trim()
    if (phrase.length === 0 || /[\r\n]/u.test(phrase) || seen.has(phrase)) continue
    seen.add(phrase)
    found.push(phrase)
  }
  return found
}

/**
 * Mask whitelisted phrases before an AI-tone scan.
 * Each phrase is replaced by neutral non-Han placeholders of exactly the same UTF-16 length, longest phrase first, so
 * text length and reading positions are preserved while the marker pattern inside the phrase can no longer match.
 * @param text - Assembled chapter text.
 * @param phrases - Exact phrases to keep. Blank entries are ignored.
 * @returns The masked text. Without phrases it is the original string.
 */
export function maskStyleWhitelist(text: string, phrases: readonly string[]): string {
  const ordered = [...new Set(phrases.map(phrase => phrase.trim()).filter(phrase => phrase.length > 0 && !/[\r\n]/u.test(phrase)))]
    .sort((left, right) => right.length - left.length || (left < right ? -1 : left > right ? 1 : 0))
  let masked = text
  for (const phrase of ordered) masked = masked.split(phrase).join(WHITELIST_PLACEHOLDER.repeat(phrase.length))
  return masked
}

/** @returns The code points of one string, so identifiers count characters instead of UTF-16 units. */
function codePoints(text: string): string[] { return [...text] }

/**
 * @param text - Chapter text.
 * @returns Narration characters for the repetition gate: dialogue and panel lines removed, then whitespace,
 * punctuation and symbols dropped. Han characters, letters and digits remain, including chapter numbers.
 */
function gateCharacters(text: string): string[] {
  const narration = text.replace(/「[^」\n]*」|“[^”\n]*”|^【[^\n]*】[^\S\n]*$/gmu, '\n')
  return codePoints(narration).filter(char => /[\p{L}\p{N}]/u.test(char))
}

/** @returns Every overlapping shingle of `size` characters, in reading order. */
function shinglesOf(chars: readonly string[], size: number): string[] {
  const shingles: string[] = []
  for (let index = 0; index + size <= chars.length; index++) shingles.push(chars.slice(index, index + size).join(''))
  return shingles
}

/** @returns Occurrence counts per shingle. */
function countsOf(shingles: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const shingle of shingles) counts.set(shingle, (counts.get(shingle) ?? 0) + 1)
  return counts
}

/** @returns The length in characters of the longest run of consecutive qualifying shingle positions. */
function longestRun(positions: ReadonlySet<number>, shingleSize: number): number {
  let longest = 0
  let run = 0
  let previous = -2
  for (const index of [...positions].sort((left, right) => left - right)) {
    run = index === previous + 1 ? run + 1 : 1
    previous = index
    longest = Math.max(longest, run + shingleSize - 1)
  }
  return longest
}

/**
 * @param name - Option name for the error.
 * @param value - Supplied option.
 * @param fallback - Release default.
 * @param minimum - Smallest supported integer.
 * @returns The option or its default.
 */
function integerOption(name: string, value: number | undefined, fallback: number, minimum: number): number {
  if (value === undefined) return fallback
  if (!Number.isSafeInteger(value) || value < minimum) throw new RangeError(`${name} must be a safe integer of at least ${minimum}`)
  return value
}

/**
 * @param name - Option name for the error.
 * @param value - Supplied option.
 * @param fallback - Release default.
 * @param minimum - Smallest supported number.
 * @returns The option or its default.
 */
function numberOption(name: string, value: number | undefined, fallback: number, minimum: number): number {
  if (value === undefined) return fallback
  if (!Number.isFinite(value) || value < minimum) throw new RangeError(`${name} must be a finite number of at least ${minimum}`)
  return value
}
