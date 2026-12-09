/**
 * Concise Chinese step labels for writing-stage child Sessions.
 * The DSH subagent drawer shows `startActivation({ label })` verbatim in a narrow (~220px) list, so a durable
 * `attempt_...` id is unreadable there. The drawer is too narrow for a book title as well: a title prefix pushed the
 * only informative part — the actual writing step — past the truncation point. These labels therefore show the step
 * name alone, so one glance says which writing step is running.
 */

/** Appended to the step for a non-zero same-key retry index. */
const RETRY_SEPARATOR = '·重试'
/** Returned for a key shape this module does not recognise. Never the raw key. */
const FALLBACK_STEP = '写作阶段'
/** Settings dimension codes, for example `e5`. The only Latin text a step keeps. */
const DIMENSION_CODE = '[a-g][0-9]+'
/** `settings/<round>/<code>/<tail>`, or `settings/<code>/<tail>` for a revision key that names no round. */
const DIMENSION_KEY = new RegExp(`^settings/(?:([0-9]+)/)?(${DIMENSION_CODE})(?:/(.*))?$`, 'u')
/** `settings/collection/<round>[/<tail>]`: the cross-dimension settings review. */
const COLLECTION_KEY = new RegExp('^settings/collection/([0-9]+)(?:/(.*))?$', 'u')
/** `settings/batch/<codes>/<tail>`: one settings batch, or its repair. */
const BATCH_KEY = new RegExp('^settings/batch/([^/]+)(?:/(.*))?$', 'u')
/** `revision/<baseArtifactId>/...`: a repair of an already applied artifact. */
const REVISION_PREFIX = new RegExp('^revision/[^/]+/', 'u')
/** The manuscript prefixes `src/writing-runner.ts` actually builds. There is no `chapter/` or `chapters/` prefix. */
const MANUSCRIPT_KEY = new RegExp('^(book-outline|chapter-outline|body|polish|continuity|continuity-snapshot)/([^/]+)(/.*)?$', 'u')
/** A chapter number segment. */
const CHAPTER_NUMBER = new RegExp('^[0-9]+$', 'u')
/** One settings-dimension code inside an arbitrary key. */
const ANY_DIMENSION_CODE = new RegExp(DIMENSION_CODE, 'u')

/**
 * Format the label of one writing-stage child Session.
 * The label carries the step only: a narrow subagent drawer truncates a book-title prefix and hides the step.
 * @param stageKey - The durable stage key. Recognised key shapes become Chinese; anything else stays `写作阶段`.
 * @param retryIndex - Earlier attempts of the same key, excluding the current one. A positive value adds `·重试N`.
 * @returns The Chinese step name, plus `·重试N` for a positive retry index.
 */
export function formatStageLabel(stageKey: string, retryIndex?: number): string {
  const step = stepName(stageKey)
  return retryIndex !== undefined && retryIndex > 0 ? `${step}${RETRY_SEPARATOR}${retryIndex}` : step
}

/**
 * @param stageKey - The durable stage key, with or without its `revision/<id>/` prefix.
 * @returns The Chinese step name.
 */
function stepName(stageKey: string): string {
  const key = stageKey.trim()
  if (key.length === 0) return FALLBACK_STEP
  const rest = key.replace(REVISION_PREFIX, '')
  // A citation repair keeps the chapter or document it repairs, not the stage that produced the review it rejected.
  if (isCitationKey(rest)) return citationStep(rest)
  // The character-card patch of a version-15 run is keyed `<settings stage>/card/<repair>`.
  if (rest.includes('/card/') || rest.startsWith('character-patch')) return characterPatchStep(rest)
  return settingsStep(rest) ?? manuscriptStep(rest) ?? FALLBACK_STEP
}

/**
 * @param key - A stage key without its revision prefix.
 * @returns Whether this stage only repairs evidence quotes.
 */
function isCitationKey(key: string): boolean {
  return key === 'citation' || key.startsWith('citation/') || /\/citations?(?:\/|$)/u.test(key)
}

/**
 * @param key - A citation-repair key.
 * @returns `第N章引用修复`, `全书大纲引用修复`, `设定e5引用修复`, `设定引用修复`, or `引用修复`.
 */
function citationStep(key: string): string {
  const scope = citationScope(key)
  return scope === null ? '引用修复' : `${scope}引用修复`
}

/**
 * @param key - A citation-repair key.
 * @returns The chapter or document the repaired evidence belongs to, or null when the key names none.
 */
function citationScope(key: string): string | null {
  const chapter = /(?:^|\/)(?:chapter-outline|body|polish|continuity|continuity-snapshot)\/([0-9]+)(?:\/|$)/u.exec(key)
  if (chapter !== null) return `第${Number(chapter[1])}章`
  if (key.startsWith('book-outline/') || key === 'book-outline') return '全书大纲'
  const dimension = DIMENSION_KEY.exec(key)
  if (dimension !== null) return `设定${dimension[2]}`
  if (key.startsWith('settings/') || key.startsWith('character-patch')) return '设定'
  return null
}

/**
 * @param key - A stage key without its revision prefix.
 * @returns `人物卡修补·e5` when a settings dimension code is present, otherwise `人物卡修补`.
 */
function characterPatchStep(key: string): string {
  const dimension = DIMENSION_KEY.exec(key)
  if (dimension !== null) return `人物卡修补·${dimension[2]}`
  const named = ANY_DIMENSION_CODE.exec(key)
  return named === null ? '人物卡修补' : `人物卡修补·${named[0]}`
}

/**
 * @param key - A stage key without its revision prefix.
 * @returns The settings step name, or null when the key is not a settings stage.
 */
function settingsStep(key: string): string | null {
  const collection = COLLECTION_KEY.exec(key)
  if (collection !== null) {
    const round = Number(collection[1])
    return round === 0 ? '设定一致性评审' : `设定一致性评审${round}`
  }
  const batch = BATCH_KEY.exec(key)
  if (batch !== null) return settingsBatchStep(batch[2] ?? '')
  if (/^settings\/(?:repair|rebind)(?:\/|$)/u.test(key)) return '设定修补'
  const dimension = DIMENSION_KEY.exec(key)
  return dimension === null ? null : settingsDimensionStep(dimension[2] ?? '', dimension[3] ?? '')
}

/**
 * @param tail - The part after `settings/batch/<codes>/`.
 * @returns The batch draft, candidate, repair or batch-fix step.
 */
function settingsBatchStep(tail: string): string {
  if (/^draft(?:\/|$)/u.test(tail)) {
    const inner = tail.slice('draft'.length)
    const repair = /\/repair\/([0-9]+)(?:\/|$)/u.exec(inner)
    if (repair !== null) return `设定返修${Number(repair[1])}`
    const candidate = /\/candidate\/([0-9]+)(?:\/|$)/u.exec(inner)
    // Candidate slots are zero-based in the key and numbered from one for a reader.
    if (candidate !== null) return `设定起草·候选${Number(candidate[1]) + 1}`
    return '设定起草'
  }
  if (/^(?:fix|repair)(?:\/|$)/u.test(tail)) return '设定修补'
  return '设定起草'
}

/**
 * @param code - The settings dimension code, for example `e5`.
 * @param tail - The part after `settings/<round>/<code>`.
 * @returns The draft, review, repair or research step of that dimension.
 */
function settingsDimensionStep(code: string, tail: string): string {
  if (/^candidate(?:\/|$)/u.test(tail)) {
    if (hasSegment(tail, 'review')) return `设定${code}评审`
    const round = roundOf(tail)
    return round > 0 ? `设定${code}返修${round}` : `设定${code}起草`
  }
  if (hasSegment(tail, 'planning')) return `设定${code}研究规划`
  if (hasSegment(tail, 'research')) return `设定${code}研究`
  return `设定${code}起草`
}

/**
 * @param key - A stage key without its revision prefix.
 * @returns The chapter or book-outline step name, or null when the key is not a manuscript stage.
 */
function manuscriptStep(key: string): string | null {
  const parsed = MANUSCRIPT_KEY.exec(key)
  if (parsed === null) return null
  const kind = parsed[1] ?? ''
  const target = parsed[2] ?? ''
  const tail = parsed[3] ?? ''
  if (kind === 'book-outline' && target === 'book') return bookOutlineStep(tail)
  if (!CHAPTER_NUMBER.test(target)) return null
  const chapter = `第${Number(target)}章`
  if (kind === 'chapter-outline') return chapterOutlineStep(chapter, tail)
  if (kind === 'body') return bodyStep(chapter, tail)
  if (kind === 'polish') return polishStep(chapter, tail)
  if (kind === 'continuity') return continuityStep(chapter, tail)
  return `${chapter}快照`
}

/**
 * @param tail - The part after `book-outline/book`.
 * @returns The book-outline step.
 */
function bookOutlineStep(tail: string): string {
  if (hasSegment(tail, 'review')) return '全书大纲评审'
  if (hasSegment(tail, 'planning')) return '全书大纲研究规划'
  if (hasSegment(tail, 'research')) return '全书大纲研究'
  if (hasPatchSegment(tail)) return '全书大纲补丁'
  const round = roundOf(tail)
  return round > 0 ? `全书大纲返修${round}` : '全书大纲'
}

/**
 * @param chapter - `第N章`.
 * @param tail - The part after `chapter-outline/<N>`.
 * @returns The chapter-outline step.
 */
function chapterOutlineStep(chapter: string, tail: string): string {
  if (hasSegment(tail, 'review')) return `${chapter}章纲评审`
  if (hasSegment(tail, 'planning')) return `${chapter}研究规划`
  if (hasSegment(tail, 'research')) return `${chapter}外部研究`
  if (hasPatchSegment(tail)) return `${chapter}章纲补丁`
  const round = roundOf(tail)
  return round > 0 ? `${chapter}章纲返修${round}` : `${chapter}章纲`
}

/**
 * @param chapter - `第N章`.
 * @param tail - The part after `body/<N>`.
 * @returns The chapter body step.
 */
function bodyStep(chapter: string, tail: string): string {
  if (hasSegment(tail, 'full')) return `${chapter}正文全文重写`
  if (hasSegment(tail, 'review')) return `${chapter}正文评审`
  if (hasSegment(tail, 'planning')) return `${chapter}研究规划`
  if (hasSegment(tail, 'research')) return `${chapter}外部研究`
  if (hasPatchSegment(tail)) return `${chapter}正文补丁`
  const round = roundOf(tail)
  return round > 0 ? `${chapter}正文返修${round}` : `${chapter}正文`
}

/**
 * @param chapter - `第N章`.
 * @param tail - The part after `polish/<N>`.
 * @returns The chapter body-polish step. `candidate/0` and `repair/0` are the first polish; a positive round is a
 * repaired polish, because the host allows exactly one guardrail retry.
 */
function polishStep(chapter: string, tail: string): string {
  const repair = /\/repair\/([0-9]+)(?:\/|$)/u.exec(tail)
  const round = repair === null ? roundOf(tail) : Number(repair[1])
  return round > 0 ? `${chapter}润色返修${round}` : `${chapter}正文润色`
}

/**
 * @param chapter - `第N章`.
 * @param tail - The part after `continuity/<N>`.
 * @returns The chapter continuity step.
 */
function continuityStep(chapter: string, tail: string): string {
  if (hasSegment(tail, 'review')) return `${chapter}连续性评审`
  if (hasSegment(tail, 'planning')) return `${chapter}研究规划`
  if (hasSegment(tail, 'research')) return `${chapter}外部研究`
  const round = roundOf(tail)
  return round > 0 ? `${chapter}连续性返修${round}` : `${chapter}连续性`
}

/**
 * @param tail - A stage key's trailing segments.
 * @returns The zero-based repair round of its `/candidate/<round>`, or 0 when it names none.
 */
function roundOf(tail: string): number {
  const segments = segmentsOf(tail)
  const index = segments.indexOf('candidate')
  const raw = index < 0 ? undefined : segments[index + 1]
  return raw !== undefined && CHAPTER_NUMBER.test(raw) ? Number(raw) : 0
}

/**
 * @param tail - A stage key's trailing segments.
 * @param name - One segment name.
 * @returns Whether that segment occurs.
 */
function hasSegment(tail: string, name: string): boolean {
  return segmentsOf(tail).includes(name)
}

/**
 * @param tail - A stage key's trailing segments.
 * @returns Whether this stage asked for a patch rather than a complete rewrite. `schema` is the runner's second body
 * patch attempt; `/patch` names the patch itself, which outline patches currently share with their candidate key.
 */
function hasPatchSegment(tail: string): boolean {
  const segments = segmentsOf(tail)
  return segments.includes('patch') || segments.includes('schema')
}

/**
 * @param tail - A stage key's trailing segments.
 * @returns The non-empty segments.
 */
function segmentsOf(tail: string): readonly string[] {
  return tail.split('/').filter(segment => segment.length > 0)
}
