/**
 * Zero-token pacing diagnostics for Chinese long-form web fiction.
 *
 * Every function here is pure and deterministic: the same chapters always produce the same report. No model call,
 * no clock, no storage and no random source. The report is advisory only. It never admits, blocks or repairs a
 * chapter, and no caller may turn one of its figures into a chapter-level veto.
 *
 * Two views share one measurement core:
 * - {@link diagnoseNovelPacing} reports the Golden Three Chapters 4D, mobile readability and suggestions for an archive.
 * - {@link chapterPacingAdvisory} returns at most two short notes for one chapter review context.
 */
import { countHanChars } from './body-text.ts'
import { splitParagraphTexts } from './paragraphs.ts'

/** Han characters read from the start of chapter 1 for the opening hook. */
export const OPENING_HOOK_HAN = 300
/** Han characters read from each early chapter for the conflict window. */
export const CONFLICT_WINDOW_HAN = 1000
/** Han characters read from the end of each chapter for the chapter-end hook. */
export const CHAPTER_END_HOOK_HAN = 250
/** Han characters of the closing beat read for cues. Short enough to stay inside the final scene. */
const CLOSING_BEAT_HAN = 90
/** A mobile-friendly paragraph holds at most this many Han characters. */
export const MOBILE_PARAGRAPH_HAN = 120
/** An uninterrupted exposition paragraph is flagged above this Han length with little dialogue or action. */
export const DENSE_EXPOSITION_HAN = 220
/** A chapter end hook at or above this score counts as a real cliffhanger. */
export const CHAPTER_END_HOOK_PASS = 60
/** Mobile readers prefer at least this share of paragraphs at or below {@link MOBILE_PARAGRAPH_HAN}. */
export const SHORT_PARAGRAPH_TARGET = 0.6
/** Reader-friendly prose usually keeps dialogue at or above this share of Han characters. */
export const DIALOGUE_TARGET = 0.15
/** Dialogue above this share starts reading like a bare script lacking spatial and interior grounding. */
export const DIALOGUE_UPPER_TARGET = 0.35
/** Minimum combined Han characters for a contiguous non-dialogue interiority pause block. */
export const INTERIORITY_BLOCK_HAN = 120
/** Share of chapters that should end on a real hook for a serialized reading rhythm. */
export const CHAPTER_END_HOOK_RATE_TARGET = 0.6
/** Chapter totals within this coefficient of variation are consistent. */
export const CONSISTENCY_TARGET = 0.7

/** Reader-facing grade for one dimension, the readability block, or the whole book. */
export type PacingGrade = '优秀' | '良好' | '待优化'
/** The four Golden Three Chapters dimensions, in report order. */
export type GoldenDimensionKey = 'openingHook' | 'conflictMomentum' | 'expositionDensity' | 'chapterEndHook'
/** Chapter word-count direction across the applied chapters. */
export type PacingTrend = '平稳' | '渐强' | '渐弱' | '波动'

/** One chapter's reader-facing prose. Prose may arrive as paragraphs or as pre-split text. */
export interface PacingChapterInput {
  readonly chapterNumber: number
  readonly title?: string
  /** Assembled scene text. Ignored when `paragraphs` is non-empty. */
  readonly text?: string
  /** Reader paragraphs in order. A caller that already split scenes passes this. */
  readonly paragraphs?: readonly string[]
}

/** One of the four Golden Three Chapters dimensions. `score` is 0–100 and higher is healthier. */
export interface GoldenDimensionReport {
  readonly key: GoldenDimensionKey
  readonly label: string
  readonly score: number
  readonly grade: PacingGrade
  /** One Chinese sentence naming the exact counts behind the score. */
  readonly detail: string
}

/** The 4D summary of chapters 1–3, or of whatever early chapters exist. */
export interface GoldenThreeReport {
  /** Applied early chapters actually measured, ascending. Partial input names only those chapters. */
  readonly chapterNumbers: readonly number[]
  /** True only when chapters 1, 2 and 3 are all present. */
  readonly complete: boolean
  readonly dimensions: readonly GoldenDimensionReport[]
  readonly score: number
  readonly grade: PacingGrade
}

/** Mobile-readability measurements for one applied chapter. */
export interface ChapterPacingMetrics {
  readonly chapterNumber: number
  /** Stored chapter title. Blank when the caller gave none. */
  readonly title: string
  readonly hanChars: number
  /** Prose paragraphs with at least one Han character. Panel-only lines are not counted. */
  readonly paragraphCount: number
  /** Share of prose paragraphs at or below {@link MOBILE_PARAGRAPH_HAN} Han characters, 0–1. */
  readonly shortParagraphRatio: number
  /** Share of Han characters inside Chinese quotes, 0–1. */
  readonly dialogueRatio: number
  readonly averageParagraphHan: number
  readonly longestParagraphHan: number
  /** Paragraphs at or above {@link DENSE_EXPOSITION_HAN} with little dialogue or action. */
  readonly denseExpositionParagraphs: number
  /** Distinct non-visual sensory cues (smell, sound, touch, bodily sensation) detected in this chapter. */
  readonly nonVisualSensoryHits: number
  /** Count of distinct non-visual sensory channels present in this chapter (0–4). */
  readonly nonVisualSensoryChannels: number
  /** Count of contiguous non-dialogue interiority pause blocks (≥{@link INTERIORITY_BLOCK_HAN} Han) in this chapter. */
  readonly interiorityBlocks: number
  /** Chapter-end hook score, 0–100. Higher is a stronger cliffhanger. */
  readonly endHookScore: number
  readonly endHookGrade: PacingGrade
  /** One Chinese sentence naming the closing cues the score came from. */
  readonly endHookDetail: string
}

/** Book-wide pacing and mobile readability, measured across every applied chapter. */
export interface ReadabilityReport {
  readonly score: number
  readonly grade: PacingGrade
  readonly shortParagraphRatio: number
  readonly dialogueRatio: number
  /** Share of chapters that carry grounded non-visual sensory cues, 0–1. */
  readonly nonVisualSensoryRate: number
  /** Share of chapters that carry at least one interiority pause block, 0–1. */
  readonly interiorityChapterRate: number
  /** Share of chapters whose end hook reaches {@link CHAPTER_END_HOOK_PASS}, 0–1. */
  readonly chapterEndHookRate: number
  readonly averageParagraphHan: number
  readonly longestParagraphHan: number
  /** 0–1, where 1 means every chapter has the same Han count. */
  readonly chapterWordConsistency: number
  readonly pacingTrend: PacingTrend
  readonly averageChapterHan: number
}

/** The complete zero-token report for one book. */
export interface NovelDiagnosticsReport {
  readonly chapterCount: number
  readonly hanChars: number
  /** Null only when no chapter was supplied. A one- or two-chapter book still gets a partial report. */
  readonly goldenThree: GoldenThreeReport | null
  readonly readability: ReadabilityReport
  /** Combined grade: half Golden Three, half readability when a Golden Three exists. */
  readonly grade: PacingGrade
  readonly chapters: readonly ChapterPacingMetrics[]
  /** 2–5 concrete Chinese suggestions for a non-empty book. Empty only for zero chapters. */
  readonly suggestions: readonly string[]
}

/** @param score - A 0–100 dimension score. @returns The reader-facing grade. */
export function pacingGrade(score: number): PacingGrade {
  return score >= 80 ? '优秀' : score >= 60 ? '良好' : '待优化'
}

const HAN = /[\u3400-\u4dbf\u4e00-\u9fff]/u
const DIALOGUE = /「[^」\n]*」|“[^”\n]*”/gu

/** Physical movement that puts the reader in a scene now. */
const ACTION_CUES = /推开|推门|撞开|冲进|冲出|拽住|扯住|抓住|握住|攥紧|捏住|拔出|拔腿|抽出|砍下|劈开|砸碎|踹开|逃出|追上|扑向|扑倒|甩开|夺过|按住|掀翻|踢开|踏进|转身|退后|逼近|抬手|扣住|低头|抬头|皱眉|咬牙|冷笑|低喝|沉声|吼道|喊道|叫道|翻窗|破门|拉开|冲上|闪身|跪|摔倒|撞上|拦住|挡在|奔向|追出|摸出|掏出|砸|摔|扯|拽|推|抓|拔|劈|砍|踢|踹|扑|甩|按|掀|握|攥|踩|敲|递|伸手|擦|掰|叠|折/u
/** Pressure, opposition, reversal or cost that makes a scene dramatic. */
const CONFLICT_CUES = /不许|不能|不敢|别动|否则|威胁|逼问|逼|质问|怒|冷声|冷笑|讥|讽|嘲|羞辱|滚|求饶|抢|夺|欠|债|退婚|离婚|逐出|开除|封杀|陷阱|骗|误会|拒绝|反对|冲突|争执|吵|打|杀|刀|枪|血|伤|死|报警|举报|告发|判决|条件|交易|代价|筹码|赌|输|赢|怕|恐惧|紧张|危机|危险|来不及|只剩|倒计时|不可能|凭什么|竟然|竟|居然|反而|却|可是|然而|突然|没想到|谁知|原来/u
/** Concrete sensory detail that grounds an opening in a body and a place. */
const SENSORY_DETAIL = /血|腥|汗|痛|抖|麻|烫|冰|凉|湿|闷|香|臭|响|亮|暗|雾|烟|雨|雪|冷|热|硬|软|刺|酸|苦|甜|咸|粗糙|光滑|脚步声|钟声|门铃|光|影|风|锈|油|馊|灰|晒|黏|发白/u
/** Non-visual sensory channels for organic texture diagnostics (no fixed quota). */
const SMELL_CUES = /味儿|气味|臭|腥|香|馊|霉|焦油|油烟|油条烟|烟味|锈味|铜锈|机油|酒气|血腥|汗味|墨粉|青汁|汽油|炭烟|潮气|八角|辣椒|面粉|发酸|发腻|呛/u
const SOUND_CUES = /噼啪|嗡嗡|哐当|哐哐|咣|啪嗒|吱呀|哗啦|砰砰|窸窣|算盘|喇叭|知了|压缩机|脚步声|钟声|门铃|笑声|哭声|咳|喘|响|敲|拍|摔|磕|响起|静得/u
const TOUCH_CUES = /烫手|发烫|发凉|冰凉|凉气|潮湿|汗湿|湿透|黏腻|黏鞋|粗糙|磨手|硌脚|硌腰|勒进|扎|蛰|洇软|发软|打滑|光滑|发硬|沉甸甸|热风|冷气|热浪|闷热/u
const BODY_CUES = /汗|饿|胃里|腰眼|脊沟|手心|掌心|指尖|虎口|后槽牙|腮帮|喉咙|嗓子|胸口|膝盖|脚趾|耳根|眼皮|脑仁|发酸|发麻|发紧|发抖|抽搐|眼前一黑|直抽|顶胃|发黏|发烧|痛|疼/u
/** Free indirect discourse, memory, self-weighing and interior struggle cues. */
const INTERIORITY_CUES = /心里|心口|心头|想起|记得|那天|那年|当年|以前|从前|昨晚|算账|算盘|盘算|权衡|划算|凭什么|偏偏|憋屈|委屈|亏欠|心虚|难堪|羞耻|体面|自嘲|忍不住|不由得|暗自|嘴上|面上|论理|按理|宁可|哪怕|万一|可他|可她|明白|醒悟|舍不得|后悔|庆幸|底线|说不清/u
/** A number with a unit, which reads as a fact rather than a mood. */
const NUMERIC_DETAIL = /[0-9]+(?:\.\d+)?|[零一二三四五六七八九十百千万亿两半]+(?:秒|分钟|小时|天|日|年|岁|米|公里|步|层|级|块|元|针|刀|口|人|次|遍|度|斤|分|刻|成|倍|尺|寸|万|亿|名|条|张|件|把|辆|间|座|只|匹|根|枚|颗|滴|缕|阵|场|声|页|章|卷|里|丈)/u
/** Abstract world-building vocabulary that reads as a prologue dump before any scene. */
const ABSTRACT_CUES = /自古以来|很久以前|很久很久|传说|传闻|据说|千百年来|千年前|万年前|历史上|这个世界|这片大陆|大陆|王国|帝国|王朝|时代|纪元|分为|共分|体系|境界|等级|规则|设定|总之|总而言之|命运|宿命|所谓|世间|天下大势|版图|疆域|种族|文明/u
/** An unresolved wedge: a question, a sound, a new presence or an unfinished action. */
const SUSPENSE_CUES = /难道|除非|只要|还没|没有|未能|不知|是否|直到|忽然|突然|就在这时|下一秒|回头|身后|门外|窗外|门铃|脚步声|睁眼|睁开了眼|停住|僵住|愣住|响了|亮了|暗了|不对劲|消失了|不见了/u
/** A turn the reader did not expect. */
const REVERSAL_CUES = /却|但|可是|然而|反而|竟然|竟|居然|原来|谁知|没想到|不料|偏偏|其实|并非/u
/** A summary wrap-up that closes the chapter instead of opening the next one. */
const FLAT_END_CUES = /就这样|于是|从此|最终|终于|这一夜|这一天|一切|平静下来|安静下来|结束了|过去了|回到|睡着了|安心|放心|松了口气|收好|合上|离开|走远|散去|归于|说完了|讲完|睡下/u

interface ChapterText {
  readonly chapterNumber: number
  readonly title: string
  readonly paragraphs: readonly string[]
  readonly text: string
}

interface OpeningAnalysis {
  readonly score: number
  readonly action: number
  readonly conflict: number
  readonly concrete: number
  readonly abstract: number
  readonly dialogue: boolean
}

interface MomentumAnalysis {
  readonly score: number
  readonly firstConflict: number
  readonly firstAction: number
  readonly averageConflict: number
}

interface ExpositionAnalysis {
  readonly score: number
  readonly denseParagraphs: number
  readonly denseChapters: readonly number[]
  readonly longestParagraphHan: number
}

interface EndHookAnalysis {
  readonly score: number
  readonly question: boolean
  readonly ellipsis: boolean
  readonly suspense: number
  readonly reversal: number
  readonly flat: boolean
}

interface AnalyzedChapter {
  readonly chapter: ChapterText
  readonly metrics: ChapterPacingMetrics
  readonly shortParagraphs: number
  readonly proseParagraphs: number
  readonly dialogueHan: number
  readonly denseParagraphs: number
  readonly endHook: EndHookAnalysis
}

/**
 * Diagnose one book without any model call.
 *
 * Chapters are de-duplicated by number (the last row wins) and sorted ascending. A book with one or two chapters
 * still returns a Golden Three report over the chapters that exist, without throwing. A book with no chapters
 * returns an empty report with `goldenThree: null` and no suggestions.
 *
 * @param chapters - Applied chapters. Paragraphs may be supplied directly or as assembled scene text.
 * @returns A complete, deterministic report. Every figure is advisory.
 */
export function diagnoseNovelPacing(chapters: readonly PacingChapterInput[]): NovelDiagnosticsReport {
  const normalized = normalizeChapters(chapters)
  const analyzed = normalized.map(chapter => analyzeChapter(chapter))
  const goldenChapters = selectGoldenChapters(normalized)
  const opening = analyzeOpening(goldenChapters[0])
  const momentum = analyzeMomentum(goldenChapters)
  const exposition = analyzeExposition(goldenChapters)
  const endHooks = goldenChapters.map(chapter => analyzeEndHook(chapter.text))
  const goldenThree = goldenChapters.length === 0 ? null : goldenReport(goldenChapters, opening, momentum, exposition, endHooks)
  const readability = readabilityReport(analyzed)
  const grade = combinedGrade(goldenThree, readability)
  return {
    chapterCount: normalized.length,
    hanChars: analyzed.reduce((sum, item) => sum + item.metrics.hanChars, 0),
    goldenThree,
    readability,
    grade,
    chapters: analyzed.map(item => item.metrics),
    suggestions: normalized.length === 0
      ? []
      : buildSuggestions({ analyzed, goldenThree, opening, momentum, exposition, readability }),
  }
}

/**
 * Two concise advisory notes for one chapter being reviewed. Never a gate.
 *
 * @param chapter - One chapter's paragraphs or assembled text.
 * @returns 0–2 short Chinese sentences. Empty for an empty chapter.
 */
export function chapterPacingAdvisory(chapter: PacingChapterInput): readonly string[] {
  const normalized = normalizeChapters([chapter])[0]
  if (normalized === undefined) return []
  const analyzed = analyzeChapter(normalized)
  if (analyzed.metrics.hanChars === 0) return []
  const notes: string[] = []
  const number = normalized.chapterNumber
  if (analyzed.metrics.endHookScore < CHAPTER_END_HOOK_PASS) {
    notes.push(`第${number}章章末 250 字缺少未决问题或反转（章末钩子 ${analyzed.metrics.endHookScore}/100），建议用一句问话、一个突然的动作或一次反转收尾。`)
  }
  if (analyzed.metrics.shortParagraphRatio < SHORT_PARAGRAPH_TARGET && analyzed.proseParagraphs > 0) {
    notes.push(`第${number}章短段比例 ${percentText(analyzed.metrics.shortParagraphRatio)}（≤${MOBILE_PARAGRAPH_HAN} 字 ${analyzed.shortParagraphs}/${analyzed.proseParagraphs} 段），建议按动作与对话切成更短的段落。`)
  }
  else if (analyzed.metrics.dialogueRatio < DIALOGUE_TARGET) {
    notes.push(`第${number}章对话占比 ${percentText(analyzed.metrics.dialogueRatio)}，建议把部分说明改成人物对话，让信息带着冲突出现。`)
  }
  else if (analyzed.metrics.dialogueRatio > DIALOGUE_UPPER_TARGET) {
    notes.push(`第${number}章对话占比 ${percentText(analyzed.metrics.dialogueRatio)}（高于 35%），偏像对白剧本，建议在换场与情绪节点补两三句简约空间白描与人物内心。`)
  }
  if (notes.length < 2 && analyzed.metrics.hanChars >= 600 && analyzed.metrics.nonVisualSensoryHits < 2) {
    notes.push(`第${number}章非视觉感官偏薄，建议依场景自然带入气味、声音、触感或身体体感，增强代入感。`)
  }
  if (notes.length === 0 && analyzed.denseParagraphs > 0) {
    notes.push(`第${number}章有 ${analyzed.denseParagraphs} 段超过 ${DENSE_EXPOSITION_HAN} 字的连续说明，建议拆成对话与动作。`)
  }
  return notes.slice(0, 2)
}

/**
 * Append advisory notes to an already chosen repair instruction. An empty note list returns the instruction unchanged.
 * The text is advisory and does not join any failure signature, admission check or blocking count.
 *
 * @param instruction - The repair text already chosen by the host.
 * @param notes - Notes from {@link chapterPacingAdvisory}.
 * @returns The instruction, with the notes appended when there are any.
 */
export function appendPacingAdvisory(instruction: string, notes: readonly string[]): string {
  if (notes.length === 0) return instruction
  return `${instruction} 节奏提示（仅供参考，不参与评审与采用判定）：${notes.join(' ')}`
}

function normalizeChapters(chapters: readonly PacingChapterInput[]): ChapterText[] {
  const byChapter = new Map<number, ChapterText>()
  for (const chapter of chapters) {
    if (!Number.isSafeInteger(chapter.chapterNumber) || chapter.chapterNumber <= 0) continue
    const given = (chapter.paragraphs ?? []).map(item => item.trim()).filter(item => item.length > 0)
    const paragraphs = given.length > 0 ? given : splitParagraphTexts(chapter.text ?? '')
    byChapter.set(chapter.chapterNumber, {
      chapterNumber: chapter.chapterNumber,
      title: chapter.title?.trim() ?? '',
      paragraphs,
      text: paragraphs.join('\n\n'),
    })
  }
  return [...byChapter.values()].sort((left, right) => left.chapterNumber - right.chapterNumber)
}

/** Chapters 1–3 when present. A book that starts later is still measured, on its first three applied chapters. */
function selectGoldenChapters(chapters: readonly ChapterText[]): readonly ChapterText[] {
  const early = chapters.filter(chapter => chapter.chapterNumber <= 3).slice(0, 3)
  return early.length > 0 ? early : chapters.slice(0, 3)
}

function analyzeChapter(chapter: ChapterText): AnalyzedChapter {
  const prose = chapter.paragraphs.filter(paragraph => countHanChars(paragraph) > 0)
  const counts = prose.map(paragraph => countHanChars(paragraph))
  const hanChars = counts.reduce((sum, value) => sum + value, 0)
  const shortParagraphs = counts.filter(value => value <= MOBILE_PARAGRAPH_HAN).length
  const dialogueHan = countHanChars(dialogueMatches(chapter.text).join(''))
  const denseParagraphs = prose.filter(paragraph => isDenseExposition(paragraph)).length
  const sensory = analyzeNonVisualSensory(chapter.text)
  const interiorityBlocks = countInteriorityBlocks(prose)
  const endHook = analyzeEndHook(chapter.text)
  return {
    chapter,
    shortParagraphs,
    proseParagraphs: prose.length,
    dialogueHan,
    denseParagraphs,
    endHook,
    metrics: {
      chapterNumber: chapter.chapterNumber,
      title: chapter.title,
      hanChars,
      paragraphCount: prose.length,
      shortParagraphRatio: ratio(shortParagraphs, prose.length),
      dialogueRatio: ratio(dialogueHan, hanChars),
      averageParagraphHan: prose.length === 0 ? 0 : Math.round(hanChars / prose.length),
      longestParagraphHan: counts.length === 0 ? 0 : Math.max(...counts),
      denseExpositionParagraphs: denseParagraphs,
      nonVisualSensoryHits: sensory.hits,
      nonVisualSensoryChannels: sensory.channels,
      interiorityBlocks,
      endHookScore: endHook.score,
      endHookGrade: pacingGrade(endHook.score),
      endHookDetail: endHookDetail(endHook),
    },
  }
}

function analyzeNonVisualSensory(text: string): { readonly hits: number; readonly channels: number } {
  const smell = cueVariety(text, SMELL_CUES)
  const sound = cueVariety(text, SOUND_CUES)
  const touch = cueVariety(text, TOUCH_CUES)
  const body = cueVariety(text, BODY_CUES)
  const channels = (smell > 0 ? 1 : 0) + (sound > 0 ? 1 : 0) + (touch > 0 ? 1 : 0) + (body > 0 ? 1 : 0)
  return { hits: smell + sound + touch + body, channels }
}

/**
 * Count contiguous non-dialogue interiority pause blocks.
 * Modern mobile prose often splits a 150–300 character interior pause across 2–4 short breathing paragraphs, so
 * adjacent low-dialogue paragraphs are grouped before checking length and interiority/body cues.
 */
function countInteriorityBlocks(paragraphs: readonly string[]): number {
  let blocks = 0
  let runHan = 0
  let runText = ''
  const flush = (): void => {
    if (runHan >= INTERIORITY_BLOCK_HAN) {
      const interior = cueVariety(runText, INTERIORITY_CUES)
      const body = cueVariety(runText, BODY_CUES)
      if (interior >= 2 || (interior >= 1 && body >= 2)) blocks += 1
    }
    runHan = 0
    runText = ''
  }
  for (const paragraph of paragraphs) {
    const han = countHanChars(paragraph)
    if (han === 0) { flush(); continue }
    const dialogueHan = countHanChars(dialogueMatches(paragraph).join(''))
    if (dialogueHan / han >= 0.35) { flush(); continue }
    runHan += han
    runText = runText.length === 0 ? paragraph : `${runText}\n${paragraph}`
  }
  flush()
  return blocks
}

function analyzeOpening(chapter: ChapterText | undefined): OpeningAnalysis {
  if (chapter === undefined) return { score: 0, action: 0, conflict: 0, concrete: 0, abstract: 0, dialogue: false }
  const window = hanPrefix(chapter.text, OPENING_HOOK_HAN)
  const action = cueVariety(window, ACTION_CUES)
  const conflict = cueVariety(window, CONFLICT_CUES)
  const concrete = cueVariety(window, NUMERIC_DETAIL) + cueVariety(window, SENSORY_DETAIL)
  const dialogue = dialogueMatches(window).length > 0
  const abstract = cueVariety(window, ABSTRACT_CUES)
  const firstParagraphHan = countHanChars(chapter.paragraphs[0] ?? '')
  const wallOfText = firstParagraphHan > 200 && action === 0 && !dialogue && concrete < 4 ? 12 : 0
  const score = clamp(0, 100, Math.round(15
    + Math.min(28, action * 7)
    + Math.min(24, conflict * 8)
    + Math.min(26, concrete * 4)
    + (dialogue ? 8 : 0)
    - Math.min(36, abstract * 9)
    - wallOfText))
  return { score, action, conflict, concrete, abstract, dialogue }
}

function analyzeMomentum(chapters: readonly ChapterText[]): MomentumAnalysis {
  if (chapters.length === 0) return { score: 0, firstConflict: 0, firstAction: 0, averageConflict: 0 }
  const windows = chapters.map(chapter => hanPrefix(chapter.text, CONFLICT_WINDOW_HAN))
  const first = windows[0] ?? ''
  const conflicts = windows.map(window => cueVariety(window, CONFLICT_CUES))
  const firstConflict = conflicts[0] ?? 0
  const firstAction = cueVariety(first, ACTION_CUES)
  const firstDialogue = countHanChars(dialogueMatches(first).join(''))
  const firstHan = Math.max(1, countHanChars(first))
  const averageConflict = average(conflicts)
  const score = clamp(0, 100, Math.round(20
    + Math.min(30, firstConflict * 7)
    + Math.min(18, firstAction * 5)
    + Math.min(15, (firstDialogue / firstHan) * 45)
    + Math.min(20, averageConflict * 4)))
  return { score, firstConflict, firstAction, averageConflict }
}

function analyzeExposition(chapters: readonly ChapterText[]): ExpositionAnalysis {
  const denseChapters: number[] = []
  let denseParagraphs = 0
  let longParagraphs = 0
  let longestParagraphHan = 0
  for (const chapter of chapters) {
    for (const paragraph of chapter.paragraphs) {
      const han = countHanChars(paragraph)
      if (han < DENSE_EXPOSITION_HAN) continue
      longParagraphs += 1
      longestParagraphHan = Math.max(longestParagraphHan, han)
      if (!isDenseExposition(paragraph)) continue
      denseParagraphs += 1
      if (!denseChapters.includes(chapter.chapterNumber)) denseChapters.push(chapter.chapterNumber)
    }
  }
  const score = clamp(0, 100, 100 - denseParagraphs * 24 - Math.max(0, longParagraphs - denseParagraphs - 2) * 4)
  return { score, denseParagraphs, denseChapters, longestParagraphHan }
}

function isDenseExposition(paragraph: string): boolean {
  const han = countHanChars(paragraph)
  if (han < DENSE_EXPOSITION_HAN) return false
  const dialogueHan = countHanChars(dialogueMatches(paragraph).join(''))
  if (dialogueHan / han >= 0.08 || cueVariety(paragraph, ACTION_CUES) >= 2) return false
  // Distinguish abstract setting/rule dumps from grounded sensory sketching or free-indirect interiority.
  if (cueVariety(paragraph, ABSTRACT_CUES) >= 2) return true
  const nonVisual = analyzeNonVisualSensory(paragraph)
  if (nonVisual.hits >= 3 && nonVisual.channels >= 2) return false
  if (cueVariety(paragraph, INTERIORITY_CUES) >= 2) return false
  return true
}

function analyzeEndHook(text: string): EndHookAnalysis {
  const tail = hanTail(text, CHAPTER_END_HOOK_HAN).trim()
  // Cues are read from the closing beat rather than a parsed "last sentence": a quoted question mark ends a Chinese
  // sentence for a splitter but not for a reader, and a closing beat keeps the quote and its reaction together.
  const closing = hanTail(text, CLOSING_BEAT_HAN).trim()
  // A question or trailing dash often sits inside Chinese closing quotes, so allow those before the end.
  const question = /[？?][”」』]?$/u.test(tail)
  const ellipsis = /(?:……|\.{3,}|——|—)[”」』]?$/u.test(tail)
  const suspense = cueVariety(closing, SUSPENSE_CUES)
  const reversal = cueVariety(closing, REVERSAL_CUES)
  const action = cueVariety(closing, ACTION_CUES) > 0
  const dialogue = dialogueMatches(closing).length > 0
  const concrete = cueVariety(closing, NUMERIC_DETAIL) + cueVariety(closing, SENSORY_DETAIL) > 0
  const flat = cueVariety(closing, FLAT_END_CUES) > 0
  let score = 35
  if (question) score += 14
  if (ellipsis) score += 10
  score += Math.min(16, suspense * 8)
  score += Math.min(16, reversal * 8)
  if (action) score += 10
  if (dialogue) score += 8
  if (concrete) score += 6
  if (flat) score -= 16
  return { score: clamp(0, 100, score), question, ellipsis, suspense, reversal, flat }
}

function endHookDetail(hook: EndHookAnalysis): string {
  const ending = hook.question ? '以问句收尾' : hook.ellipsis ? '以省略或破折号收尾' : hook.flat ? '平铺收束' : '留有未决线索'
  return `章末 250 字：${ending} · 悬念 ${hook.suspense} 处 · 反转 ${hook.reversal} 处`
}

function goldenReport(
  chapters: readonly ChapterText[],
  opening: OpeningAnalysis,
  momentum: MomentumAnalysis,
  exposition: ExpositionAnalysis,
  endHooks: readonly EndHookAnalysis[],
): GoldenThreeReport {
  const chapterNumbers = chapters.map(chapter => chapter.chapterNumber)
  const complete = chapterNumbers.length === 3 && chapterNumbers[0] === 1 && chapterNumbers[1] === 2 && chapterNumbers[2] === 3
  const hookAverage = endHooks.length === 0 ? 0 : Math.round(average(endHooks.map(hook => hook.score)))
  const dimensions: GoldenDimensionReport[] = [
    {
      key: 'openingHook',
      label: '开篇钩子',
      score: opening.score,
      grade: pacingGrade(opening.score),
      detail: `开篇 300 字：动作 ${opening.action} 处 · 冲突 ${opening.conflict} 处 · 具体细节 ${opening.concrete} 处 · 对话${opening.dialogue ? '开场' : '缺席'}${opening.abstract > 0 ? ` · 背景铺陈 ${opening.abstract} 处` : ''}`,
    },
    {
      key: 'conflictMomentum',
      label: '冲突推进',
      score: momentum.score,
      grade: pacingGrade(momentum.score),
      detail: `前 1,000 字：冲突线索 ${momentum.firstConflict} 处 · 动作 ${momentum.firstAction} 处 · 早期章均冲突 ${round1(momentum.averageConflict)} 处`,
    },
    {
      key: 'expositionDensity',
      label: '灌输密度',
      score: exposition.score,
      grade: pacingGrade(exposition.score),
      detail: exposition.denseParagraphs === 0
        ? `前 ${chapters.length} 章未见超过 ${DENSE_EXPOSITION_HAN} 字的连续说明段，叙述以场景推进为主`
        : `前 ${chapters.length} 章有 ${exposition.denseParagraphs} 段超过 ${DENSE_EXPOSITION_HAN} 字的连续说明（最长 ${exposition.longestParagraphHan} 字），建议拆成对话与动作`,
    },
    {
      key: 'chapterEndHook',
      label: '章末悬念',
      score: hookAverage,
      grade: pacingGrade(hookAverage),
      detail: `第 ${chapterNumbers.join('、')} 章章末 250 字平均钩子 ${hookAverage}/100${hookAverage >= CHAPTER_END_HOOK_PASS ? '，收尾留有追读动力' : '，收尾偏平，读者缺少点开下一章的理由'}`,
    },
  ]
  const score = Math.round(average(dimensions.map(item => item.score)))
  return { chapterNumbers, complete, dimensions, score, grade: pacingGrade(score) }
}

function readabilityReport(analyzed: readonly AnalyzedChapter[]): ReadabilityReport {
  if (analyzed.length === 0) {
    return {
      score: 0, grade: '待优化', shortParagraphRatio: 0, dialogueRatio: 0, nonVisualSensoryRate: 0, interiorityChapterRate: 0, chapterEndHookRate: 0,
      averageParagraphHan: 0, longestParagraphHan: 0, chapterWordConsistency: 1, pacingTrend: '平稳', averageChapterHan: 0,
    }
  }
  const paragraphs = analyzed.reduce((sum, item) => sum + item.proseParagraphs, 0)
  const shortParagraphs = analyzed.reduce((sum, item) => sum + item.shortParagraphs, 0)
  const dialogueHan = analyzed.reduce((sum, item) => sum + item.dialogueHan, 0)
  const hanChars = analyzed.reduce((sum, item) => sum + item.metrics.hanChars, 0)
  const chapterCount = analyzed.length
  const hooks = analyzed.filter(item => item.metrics.endHookScore >= CHAPTER_END_HOOK_PASS).length
  const sensoryChapters = analyzed.filter(item => item.metrics.nonVisualSensoryHits >= 2).length
  const interiorityChapters = analyzed.filter(item => item.metrics.interiorityBlocks >= 1).length
  const counts = analyzed.map(item => item.metrics.hanChars)
  const averageChapterHan = Math.round(hanChars / chapterCount)
  const consistency = chapterWordConsistency(counts)
  const shortParagraphRatio = ratio(shortParagraphs, paragraphs)
  const dialogueRatio = ratio(dialogueHan, hanChars)
  const nonVisualSensoryRate = ratio(sensoryChapters, chapterCount)
  const interiorityChapterRate = ratio(interiorityChapters, chapterCount)
  const chapterEndHookRate = ratio(hooks, chapterCount)
  const longestParagraphHan = analyzed.reduce((max, item) => Math.max(max, item.metrics.longestParagraphHan), 0)
  const shortScore = clamp(0, 100, Math.round((shortParagraphRatio / SHORT_PARAGRAPH_TARGET) * 100))
  const dialogueScore = dialogueBandScore(dialogueRatio)
  const score = Math.round(
    0.30 * shortScore
    + 0.22 * dialogueScore
    + 0.23 * chapterEndHookRate * 100
    + 0.13 * consistency * 100
    + 0.06 * nonVisualSensoryRate * 100
    + 0.06 * interiorityChapterRate * 100,
  )
  return {
    score,
    grade: pacingGrade(score),
    shortParagraphRatio,
    dialogueRatio,
    nonVisualSensoryRate,
    interiorityChapterRate,
    chapterEndHookRate,
    averageParagraphHan: paragraphs === 0 ? 0 : Math.round(hanChars / paragraphs),
    longestParagraphHan,
    chapterWordConsistency: consistency,
    pacingTrend: pacingTrendOf(counts),
    averageChapterHan,
  }
}

/** Band score for dialogue share: 15%–35% is healthy; below 15% or above 35% (bare script) tapers down smoothly. */
function dialogueBandScore(dialogueRatio: number): number {
  if (dialogueRatio <= 0) return 0
  if (dialogueRatio < DIALOGUE_TARGET) return clamp(0, 100, Math.round((dialogueRatio / DIALOGUE_TARGET) * 90))
  if (dialogueRatio <= DIALOGUE_UPPER_TARGET) return 100
  return clamp(30, 100, Math.round(100 - ((dialogueRatio - DIALOGUE_UPPER_TARGET) / 0.45) * 70))
}

function combinedGrade(golden: GoldenThreeReport | null, readability: ReadabilityReport): PacingGrade {
  if (golden === null) return pacingGrade(readability.score)
  return pacingGrade(Math.round(golden.score * 0.5 + readability.score * 0.5))
}

interface SuggestionInput {
  readonly analyzed: readonly AnalyzedChapter[]
  readonly goldenThree: GoldenThreeReport | null
  readonly opening: OpeningAnalysis
  readonly momentum: MomentumAnalysis
  readonly exposition: ExpositionAnalysis
  readonly readability: ReadabilityReport
}

/** 2–5 concrete Chinese notes, ordered by the biggest reader-facing risk first. */
function buildSuggestions(input: SuggestionInput): readonly string[] {
  const suggestions: string[] = []
  const firstNumber = input.goldenThree?.chapterNumbers[0] ?? input.analyzed[0]?.chapter.chapterNumber ?? 1
  if (input.opening.score < 60) {
    suggestions.push(`第${firstNumber}章开篇 300 字只有动作 ${input.opening.action} 处、冲突 ${input.opening.conflict} 处，建议把背景交代后移，用一句对话或一个具体动作先把读者拉进现场。`)
  }
  if (input.exposition.denseParagraphs > 0) {
    const chapters = input.exposition.denseChapters.slice(0, 3).join('、')
    suggestions.push(`第${chapters}章共有 ${input.exposition.denseParagraphs} 段超过 ${DENSE_EXPOSITION_HAN} 字的连续说明段（最长 ${input.exposition.longestParagraphHan} 字），建议拆成 2–3 个短段，并把设定改成人物对话或动作带出。`)
  }
  if (input.readability.shortParagraphRatio < SHORT_PARAGRAPH_TARGET) {
    const short = input.analyzed.reduce((sum, item) => sum + item.shortParagraphs, 0)
    const paragraphs = input.analyzed.reduce((sum, item) => sum + item.proseParagraphs, 0)
    suggestions.push(`全书短段比例 ${percentText(input.readability.shortParagraphRatio)}（${short}/${paragraphs} 段 ≤${MOBILE_PARAGRAPH_HAN} 字），低于移动端建议的 60%，建议按“动作—反应—新信息”切开长段。`)
  }
  if (input.readability.dialogueRatio < DIALOGUE_TARGET) {
    const quietest = lowestDialogueChapter(input.analyzed)
    suggestions.push(`对话占比 ${percentText(input.readability.dialogueRatio)}，低于建议的 15%${quietest === null ? '' : `，第${quietest.chapter.chapterNumber}章尤其偏少`}，建议把说明性内容改由人物对话带出，让信息带着冲突出现。`)
  }
  else if (input.readability.dialogueRatio > DIALOGUE_UPPER_TARGET) {
    const chattiest = highestDialogueChapter(input.analyzed)
    suggestions.push(`对话占比 ${percentText(input.readability.dialogueRatio)}，高于建议区间（15–35%）${chattiest === null ? '' : `，第${chattiest.chapter.chapterNumber}章尤为集中`}，读感偏像对白剧本，建议在换场与情绪节点补简约空间白描与人物内心。`)
  }
  if (input.readability.nonVisualSensoryRate < 0.6 && input.readability.averageChapterHan >= 600) {
    suggestions.push(`非视觉感官覆盖率 ${percentText(input.readability.nonVisualSensoryRate)}，建议依场景自然融入气味、声音、触感或身体体感，增强代入感。`)
  }
  if (input.readability.interiorityChapterRate < 0.5 && input.readability.averageChapterHan >= 1200) {
    suggestions.push(`内心停顿覆盖率 ${percentText(input.readability.interiorityChapterRate)}，建议在受辱、抉择或独处节点留出自由间接引语心理呼吸。`)
  }
  if (input.readability.chapterEndHookRate < CHAPTER_END_HOOK_RATE_TARGET) {
    const flat = input.analyzed
      .filter(item => item.metrics.endHookScore < CHAPTER_END_HOOK_PASS)
      .map(item => item.chapter.chapterNumber)
      .slice(0, 3)
    suggestions.push(`第${flat.join('、')}章章末 250 字为平铺收束，章末钩子率 ${percentText(input.readability.chapterEndHookRate)}，建议用未决问题、反转或未完成动作收尾。`)
  }
  if (input.momentum.score < 60) {
    suggestions.push(`前 1,000 字冲突线索仅 ${input.momentum.firstConflict} 处、动作 ${input.momentum.firstAction} 处，压力出现偏晚，建议在第 1 章前段安排一次明确的施压或拒绝。`)
  }
  if (input.readability.chapterWordConsistency < CONSISTENCY_TARGET && input.analyzed.length > 1) {
    const drifting = farthestChapter(input.analyzed, input.readability.averageChapterHan)
    suggestions.push(`全书章节字数一致性 ${percentText(input.readability.chapterWordConsistency)}${drifting === null ? '' : `，第${drifting.chapter.chapterNumber}章 ${drifting.metrics.hanChars} 字与均值 ${input.readability.averageChapterHan} 字差距最大`}，建议把单章控制在均值的 ±15% 内。`)
  }
  else if (input.readability.pacingTrend === '波动' && input.analyzed.length > 1) {
    suggestions.push(`章节字数波动较大（${input.readability.averageChapterHan} 字均值），建议按卷统一单章目标字数，避免长短章交替打断阅读节奏。`)
  }
  if (suggestions.length < 2) {
    suggestions.push(`整体节奏健康：短段比例 ${percentText(input.readability.shortParagraphRatio)}、对话占比 ${percentText(input.readability.dialogueRatio)}、章末钩子率 ${percentText(input.readability.chapterEndHookRate)}，建议保持每 800–1200 字一次小转折。`)
  }
  if (suggestions.length < 2) {
    suggestions.push(`下一轮可复核第${firstNumber}章开篇与章末的呼应：开头抛出的问题在章末给出半个答案，追读动力会更稳。`)
  }
  return suggestions.slice(0, 5)
}

function lowestDialogueChapter(analyzed: readonly AnalyzedChapter[]): AnalyzedChapter | null {
  let lowest: AnalyzedChapter | null = null
  for (const item of analyzed) {
    if (item.metrics.hanChars === 0) continue
    if (lowest === null || item.metrics.dialogueRatio < lowest.metrics.dialogueRatio) lowest = item
  }
  return lowest
}

function highestDialogueChapter(analyzed: readonly AnalyzedChapter[]): AnalyzedChapter | null {
  let highest: AnalyzedChapter | null = null
  for (const item of analyzed) {
    if (item.metrics.hanChars === 0) continue
    if (highest === null || item.metrics.dialogueRatio > highest.metrics.dialogueRatio) highest = item
  }
  return highest
}

function farthestChapter(analyzed: readonly AnalyzedChapter[], averageHan: number): AnalyzedChapter | null {
  let farthest: AnalyzedChapter | null = null
  let distance = -1
  for (const item of analyzed) {
    const current = Math.abs(item.metrics.hanChars - averageHan)
    if (current > distance) {
      farthest = item
      distance = current
    }
  }
  return farthest
}

function chapterWordConsistency(counts: readonly number[]): number {
  if (counts.length < 2) return 1
  const mean = average(counts)
  if (mean === 0) return 1
  const variance = average(counts.map(count => (count - mean) ** 2))
  return Math.max(0, Math.min(1, Math.round((1 - Math.sqrt(variance) / mean) * 1000) / 1000))
}

function pacingTrendOf(counts: readonly number[]): PacingTrend {
  if (counts.length < 2) return '平稳'
  const mean = average(counts)
  if (mean === 0) return '平稳'
  const variance = average(counts.map(count => (count - mean) ** 2))
  if (Math.sqrt(variance) / mean > 0.5) return '波动'
  const half = Math.floor(counts.length / 2)
  const early = average(counts.slice(0, half))
  const late = average(counts.slice(-half))
  if (early === 0) return '平稳'
  if (late > early * 1.12) return '渐强'
  if (late < early * 0.88) return '渐弱'
  return '平稳'
}

function dialogueMatches(text: string): readonly string[] {
  return [...text.matchAll(DIALOGUE)].map(match => match[0])
}

function cueVariety(text: string, cue: RegExp): number {
  return new Set([...text.matchAll(new RegExp(cue.source, 'gu'))].map(match => match[0])).size
}

/** The first `limit` Han characters of `text`, punctuation between them included. */
function hanPrefix(text: string, limit: number): string {
  let han = 0
  let end = 0
  for (const char of text) {
    end += char.length
    if (!HAN.test(char)) continue
    han += 1
    if (han >= limit) break
  }
  return text.slice(0, end)
}

/** The last `limit` Han characters of `text`, punctuation between them included. */
function hanTail(text: string, limit: number): string {
  const chars = Array.from(text)
  let han = 0
  let start = chars.length
  while (start > 0 && han < limit) {
    start -= 1
    if (HAN.test(chars[start] ?? '')) han += 1
  }
  return chars.slice(start).join('')
}

function ratio(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 1000) / 1000
}

function average(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function clamp(minimum: number, maximum: number, value: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

function percentText(ratioValue: number): string {
  return `${Math.round(ratioValue * 100)}%`
}
