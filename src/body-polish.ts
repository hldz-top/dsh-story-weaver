/**
 * Deterministic host guardrail for the optional body-polish stage.
 *
 * Polishing rewrites wording, never story. The host therefore refuses a polish reply that changes the chapter identity,
 * drops or reorders a planned scene, leaves the configured length window, moves the chapter far away from the approved
 * draft's length, loses a present cast member, or adds heavy AI-tone markers the approved draft did not carry. Every
 * check is code, so a polish round never depends on another model judgement and never fails the chapter: a rejected
 * reply is either repaired once or discarded in favour of the already approved draft.
 */
import { detectAiTone, gradeAiTone, type GradedAiToneMarker } from './ai-tone.ts'
import { assembleBody, countStoryWords } from './body-text.ts'
import type { BodyOutput } from './stage-output.ts'

/** One approved draft and the polish reply judged against it. */
export interface PolishGuardrailInput {
  readonly draft: BodyOutput
  readonly polished: BodyOutput
  readonly minChapterWords: number
  readonly maxChapterWords: number
  /** Names the chapter outline places on stage. A name the draft shows must still appear after polish. */
  readonly castNames?: readonly string[]
  /**
   * Optional upper growth ratio allowed above the draft word count (for example 0.40 on prompt version 26 so polish
   * can enrich spatial, sensory and interior texture). Omitted keeps the symmetric {@link POLISH_WORD_DRIFT_RATIO}.
   */
  readonly maxGrowthRatio?: number
}

/** Passing counts, or the exact violated rules with one actionable Chinese repair instruction. */
export type PolishGuardrailResult =
  | { readonly ok: true; readonly draftWords: number; readonly polishedWords: number }
  | { readonly ok: false; readonly reasons: readonly string[]; readonly instruction: string; readonly draftWords: number; readonly polishedWords: number }

/**
 * Largest allowed downward distance (and legacy symmetric distance) between the approved draft and the polish reply.
 * The prompt asks for -15%; the host admits -20% so ordinary trimming or tightening is not treated as a rewrite.
 */
export const POLISH_WORD_DRIFT_RATIO = 0.20

/**
 * Largest allowed upward growth ratio for prompt version 26 polish, giving room to add concise spatial sketching,
 * non-visual sensory detail and character interiority while staying inside the configured chapter ceiling.
 */
export const POLISH_WORD_GROWTH_RATIO = 0.40

/**
 * One deterministic AI-tone scan of assembled chapter prose: the version-7 detector with its density grade.
 * @param text - Assembled chapter prose.
 * @returns One marker per detected rule, each carrying hint, notice or heavy.
 */
export function scanAiTone(text: string): readonly GradedAiToneMarker[] {
  return gradeAiTone(detectAiTone(text)).markers
}

/**
 * Judge one polish reply against the draft it was asked to polish.
 * @param input - Approved draft, polish reply, host chapter bounds and the chapter's cast names.
 * @returns Passing word counts, or every violated rule with one Chinese repair instruction naming them.
 */
export function validatePolishedBody(input: PolishGuardrailInput): PolishGuardrailResult {
  const draftText = assembleBody(input.draft)
  const polishedText = assembleBody(input.polished)
  const draftWords = countStoryWords(draftText)
  const polishedWords = countStoryWords(polishedText)
  const reasons: string[] = []
  if (input.polished.chapterNumber !== input.draft.chapterNumber) {
    reasons.push(`章节号从 ${input.draft.chapterNumber} 变成了 ${input.polished.chapterNumber}`)
  }
  const draftScenes = input.draft.scenes.map(scene => scene.sceneId)
  const polishedScenes = input.polished.scenes.map(scene => scene.sceneId)
  if (polishedScenes.length !== draftScenes.length || polishedScenes.some((sceneId, index) => sceneId !== draftScenes[index])) {
    reasons.push(`场景列表必须与通过的正文完全一致：原稿 [${draftScenes.join(', ')}]，润色稿 [${polishedScenes.join(', ')}]`)
  }
  const blank = input.polished.scenes.flatMap((scene, index) => scene.text.trim().length === 0 ? [`第 ${index + 1} 场（${scene.sceneId}）正文为空`] : [])
  if (blank.length > 0) reasons.push(blank.join('；'))
  if (polishedWords < input.minChapterWords || polishedWords > input.maxChapterWords) {
    reasons.push(`全章字数 ${polishedWords} 不在允许范围 ${input.minChapterWords}–${input.maxChapterWords} 内`)
  }
  const maxGrowth = input.maxGrowthRatio ?? POLISH_WORD_DRIFT_RATIO
  if (draftWords > 0) {
    const deltaRatio = (polishedWords - draftWords) / draftWords
    if (deltaRatio < -POLISH_WORD_DRIFT_RATIO) {
      reasons.push(`全章字数 ${polishedWords} 比原稿 ${draftWords} 缩减 ${Math.round(Math.abs(deltaRatio) * 1000) / 10}%，超过允许的 ${Math.round(POLISH_WORD_DRIFT_RATIO * 100)}%`)
    } else if (deltaRatio > maxGrowth) {
      reasons.push(`全章字数 ${polishedWords} 与原稿 ${draftWords} 相差 ${Math.round(deltaRatio * 1000) / 10}%，超过允许的 ${Math.round(maxGrowth * 100)}%`)
    }
  }
  const lostCast = [...new Set((input.castNames ?? []).map(name => name.trim()))].filter(name => name.length > 0 && draftText.includes(name) && !polishedText.includes(name))
  if (lostCast.length > 0) reasons.push(`原稿中的出场人物在润色稿里消失：${lostCast.join('、')}`)
  const draftHeavy = scanAiTone(draftText).filter(marker => marker.grade === 'heavy').length
  const polishedHeavy = scanAiTone(polishedText).filter(marker => marker.grade === 'heavy').length
  if (polishedHeavy > draftHeavy) reasons.push(`重度 AI 腔标记从 ${draftHeavy} 类增加到 ${polishedHeavy} 类（破折号、顿号罗列、翻案腔、句首连接词等）`)
  if (reasons.length === 0) return { ok: true, draftWords, polishedWords }
  return { ok: false, reasons, instruction: polishRepairInstruction({ reasons, draftWords, minChapterWords: input.minChapterWords, maxChapterWords: input.maxChapterWords, maxGrowth }), draftWords, polishedWords }
}

/** @returns One concise Chinese instruction that names every violated rule, so a single retry can fix it. */
function polishRepairInstruction(input: { readonly reasons: readonly string[]; readonly draftWords: number; readonly minChapterWords: number; readonly maxChapterWords: number; readonly maxGrowth: number }): string {
  const driftClause = input.maxGrowth === POLISH_WORD_DRIFT_RATIO
    ? `并与原稿 ${input.draftWords} 字相差不超过 ${Math.round(POLISH_WORD_DRIFT_RATIO * 100)}%`
    : `并相对原稿 ${input.draftWords} 字控制在 -${Math.round(POLISH_WORD_DRIFT_RATIO * 100)}% 至 +${Math.round(input.maxGrowth * 100)}% 之内`
  return `润色稿未通过宿主校验，请只修正下列问题后重新返回完整章节：${input.reasons.map((reason, index) => `${index + 1}) ${reason}`).join('；')}。` +
    `硬性要求：章节号、场景 id 及顺序与原稿完全一致；不得增删人物或删改情节、伏笔与既有事实；` +
    `全章字数必须落在 ${input.minChapterWords}–${input.maxChapterWords} 之间，${driftClause}；` +
    `不得新增原稿没有的重度 AI 腔表达。`
}
