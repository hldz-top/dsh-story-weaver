/**
 * Version-19 plain-prose body channel.
 *
 * Versions 1–18 asked the model to write a novel inside a JSON string: the prompt carried an English tool protocol,
 * the inputs were inlined as HOST_INPUTS JSON, and the reply had to escape every quotation mark and line feed. The
 * prompt version 19 body stage instead sends one clean Chinese brief and reads back scene-marked Markdown. The host
 * parses that text into the same {@link BodyOutput} the JSON path produced, so storage, resume, review, continuity and
 * preview keep reading one body schema. Older prompt versions never call this module, so their bytes stay frozen.
 */
import type { PacingPreset } from './pacing-preset.ts'
import type { CastCard, MisreadMapEntry } from './scene-cast.ts'
import { StageExecutionError } from './stage-executor.ts'
import { bodyPacingLines, type PromptVersion } from './stage-prompts.ts'
import type { BodyOutput, StageInputRef } from './stage-output.ts'

/** System message of the plain-prose body stage. Chinese, direct, and free of the JSON capture protocol. */
export const BODY_PROSE_SYSTEM = '你是中文网文作家，只负责写出人物鲜活、情绪有温度、节奏自然的小说正文。直接按要求输出带场景标记的纯中文正文，不要输出 JSON、不要代码围栏、不要前言、不要后记、不要自评。'

/**
 * Version-19 craft brief. Version 18 proved that one positive Chinese brief beats a stack of English negative patches,
 * but live chapters came back emotionally flat: the protagonist stayed a report card, and big confrontations were
 * compressed into ten lines. This brief keeps every version-18 gain and puts the living person back: physical
 * awkwardness, small-town interiority, and room for a major scene to push and pull. The demonstration is an unrelated
 * scene, cited only for pressure and natural dialogue density; it must never be copied into this book.
 */
export const BODY_CRAFT_V19 = [
  '活人魂与情绪温度（最重要）：主角首先是个活人，然后才是棋手。写透他的真实生理狼狈与鲜活的小市民心理活动：怕死、肉疼、懵逼、强装镇定、心里骂娘嘴上客气、算大数算到发晕、脚趾在鞋里抠地。重点冲突大戏（试丹、当众问话、谈判、生死危机）必须给足推拉与呼吸篇幅，一句一句演透，严禁十行病历卡式草草过场。',
  '世界与配角写“重”、写“真”，严禁降智捧哏。大人物按自己的身份、城府、规矩与骄傲行事，不围着主角转；喜感与张力来自庄重威压与主角务实求生之间的真实落差，不靠配角说傻话、装呆萌或刻意抖包袱。',
  '九成（90%）扎实自然的叙事，一成（10%）精准的反差落地。感官落到实处；不强行造怪异俏皮的比喻，不物化身体部位，也不堆花哨类比；不高频塞现代职场段子；不默写长串换算乘法表。角色自己的职业口吻留在对白和自然念头里，旁白不借用现代技术或金融术语打比方。大纲明确要求的面板、账单、表格照原样保留，不多编一行。',
  '对话嵌进动作、停顿与心理拉扯，严禁乒乓球式的短问答。不要连续写三行以上干瘪单句的一问一答；人物说话要有顾忌、犹豫、卡壳，有咽回去的半句话。',
  '严禁让路人或旁白当笑点字幕。错位靠动作、停顿，以及对方顺着歪理做出的举动来呈现；绝不写「有人低声说：原来是……」替读者翻译，也不用旁白解释笑点。严格守住第三人称限知，不钻进旁人脑子写内心独白。',
  '硬防线与排版：绝不从未来视角回顾，禁「后来会想起」「后来他才知道」「多年以后」；禁时代穿帮词，古风或修仙场景不要误用玻璃这类现代器物词；少用「不是……而是……」「说到底」「这意味着」以及句首的「然而」「因此」「此外」；破折号全章不超过 2 处；不用「恐怖如斯」「深不可测」「高深莫测」「倒吸一口凉气」「众人皆惊」这类空洞套话；大纲与约束是写作指引，绝不复述或改写成旁白总结句。段与段之间必须空一行；对话统一使用中文双引号“”，不要用「」或英文直引号。',
  '附一段无关题材的正经笔法示范，只参考威压感、活人反应与自然对话密度，与本书无关，严禁照搬人物、情节或设定：\n【笔法示范·无关题材】老将军坐在堂上没抬头，只慢条斯理擦着刀背。堂下跪着的小吏后背早湿透了，偷眼瞧了瞧那把能削铁的横刀，咽了口唾沫，硬着头皮把手里那本缺了角的账册往前推了半寸：“大人，军粮的数对得上，就是……上个月押车的骡子病死两头，那六两银子的槽头费，您看是不是签个字冲了？”擦刀的手停住了。堂侧两名亲兵齐刷刷按住刀柄，老将军缓缓抬眼，打量他半晌，竟把刀插回鞘里，冲门外喊了一声：“去，把户部送来的那批陈粮全退回去，人家眼里揉不得沙子。”小吏张着嘴，愣在原地不敢动弹，后槽牙咬得发酸，脚趾在靴子里死死抠着地面，心里把来年的俸禄翻来覆去算了个遍。',
]

/**
 * Version-20 dramatic tension and anti-polite-ending rule. Version 19 restored the living person, but chapters still
 * came back as a frictionless walkthrough: the protagonist won on the first attempt and the last two hundred characters
 * settled into a polite wrap-up. This brief keeps the version-19 craft and states the dramatic engine: suffer first,
 * make the opposition genuinely self-interested, let the reversal land in a pause, and stop on the outline's
 * `cliffhanger` without relief. It is injected only on prompt version 20 and later.
 */
export const BODY_DRAMA_V20 = [
  '反和平收口铁律：①严禁一路顺风和一回合速通，每场先抑后扬，照章纲演足一轮受挫或恶化，把憋屈、肉疼与紧迫感拉满，再让好运、真话错位或算账巧思掀翻局势；②对手有硬骨头和真利益，反派、老商贾、执事与高人按贪婪、精明、规矩、傲慢施压，不因主角开口就软化让步；③错位高潮留足停顿与压迫，用对方脸色和举动演透反差；④最后 200 字严禁松口气、体面散场、和解退场或盘算次日日程，必须照 cliffhanger 硬卡在威胁逼脸、退路封死或变故炸开的未完成瞬间。',
]

/**
 * Version-23 anti-mime and anti-padding rule. Version 20 fixed the frictionless walkthrough, but climaxes still came
 * back as cold literary mime: the narrator noted that something flickered in someone's eyes and moved on, so the
 * opponent's or the onlookers' breakdown never actually played. This brief keeps the limited third person and the ban on
 * bystander translation, and instead demands the visible reaction be performed to the hilt. It also stops a chapter from
 * opening with weather, travel or a long seated interior monologue, and forbids the book title inside an in-world
 * document or a character's line. It is injected only on prompt version 23 and later.
 */
export const BODY_PUNCH_V23 = [
  '打破“文艺哑剧”：依然严禁路人或旁白替读者翻译笑点，也依然守住第三人称限知、不钻进旁人脑子；但必须把对手或围观者外显的微表情崩坏、变脸、手抖、腿软、抢着赔礼、脑补失控后的荒诞举动演足演透，严禁用“眼底掠过一丝什么”这类冷冰冰的一笔带过敷衍高潮。',
  '高密度开场与反注水：每场直接切入矛盾现场，不拿大段天气、赶路或干坐心理独白垫字数；严禁把书名硬塞进角色的官方文书或台词里造成出戏。',
]

/**
 * Version-26 natural sensory, concise spatial sketching and interiority craft brief.
 * Replaces the version-19/23 rules that inadvertently suppressed environment and interiority as padding.
 * Applies to every pacing preset on version 26+, while versions 19–25 stay byte-identical.
 */
export const BODY_CRAFT_V26 = [
  '活人魂与心理纵深（最重要）：主角首先是个活人，然后才是棋手。除了一瞬间的狼狈与求生反应，更要在关键情绪停顿点（受辱后、做决定前、独处时、拿到或失去重要筹码时）自然留出内心呼吸——写他的往事闪回、算账权衡、自嘲或自我拉扯。用自由间接引语贴着视角自然流淌，不写“他心想：”“他内心十分……”；情绪优先通过身体反应与微动作外化，少用“愤怒”“紧张”“委屈”这类抽象标签词。重点冲突大戏给足推拉篇幅，严禁病历卡式草草过场。',
  '世界与配角写“重”、写“真”，严禁降智捧哏。大人物按自己的身份、城府、规矩与骄傲行事，不围着主角转；喜感与张力来自庄重威压与主角务实求生之间的真实落差，不靠配角说傻话、装呆萌或刻意抖包袱。',
  '感官落地与经验比喻：九成扎实自然的叙事，一成精准的反差落地。感官不要只停在视觉，依场景自然带入气味、声音、触感与身体体感（冷热、汗、疼、饿、黏腻等），优先呼应参考材料里已确立的场所感官锚点与人物习惯并随处境微调，绝不机械凑数或逐字照搬前章。鼓励自然贴切的比喻，喻体应来自主角自己的职业、生活与经验世界；禁止空泛文艺腔、物化身体部位、堆砌花哨类比，旁白不借用现代技术或金融术语打比方。大纲明确要求的面板、账单、表格照原样保留，冷短独立成段，不多编一行。',
  BODY_CRAFT_V19[3]!,
  BODY_CRAFT_V19[4]!,
  BODY_CRAFT_V19[5]!,
  BODY_CRAFT_V19[6]!,
]

/**
 * Version-26 anti-mime and concise spatial sketching rule.
 * Narrows the immediate-conflict opening rule to the opening 300 characters of chapter 1, and turns scene openings into
 * concise two-to-three-sentence spatial sketches that ground the reader without dragging into weather filler.
 */
export const BODY_PUNCH_V26 = [
  BODY_PUNCH_V23[0]!,
  '简约空间白描与开篇边界：全书第一章开头前 300 字内尽快立住人物与冲突；此后每进入一个新场景（换地点或隔了一段时间），顺手用简约的两三句话立住空间（光线、温度、关键物件或环境动静，带着主角当下的眼光与情绪），再自然切入冲突——绝不写成冗长铺陈或与情绪无关的天气预报流水账。严禁把书名硬塞进角色的官方文书或台词里造成出戏。',
]

/** One material document handed to the prose brief, already reduced to what the writer should see. */
export interface BodyProseMaterial {
  /** Stored artifact kind, or another known material label. */
  readonly kind: string
  /** Exact text served for that material. */
  readonly text: string
}

/** Everything the version-19 body brief needs; every value is already resolved by the host. */
export interface BodyProseInput {
  readonly chapterNumber: number
  readonly sceneIds: readonly string[]
  readonly obligations: readonly { readonly id: string; readonly description: string }[]
  readonly minChapterWords: number
  readonly maxChapterWords: number
  /** Chapter-total target the host counted from the configured range. */
  readonly aimWords: number
  /** Materials in the order the host declared them. */
  readonly inputs: readonly BodyProseMaterial[]
  /** Chapter-1 opening contract. Omitted or false states nothing. */
  readonly openingIn50?: boolean
  /** Present-character cards from the chapter outline. */
  readonly castCards?: readonly CastCard[]
  /** Scene misread frames from the chapter outline. */
  readonly misreadMap?: readonly MisreadMapEntry[]
  /** Cast names that are not on the e5/e6 card. */
  readonly uncastNames?: readonly string[]
  /** Marker the host uses when cards were dropped to fit the budget. */
  readonly castCardsOmitted?: string
  /** Host validation failure this attempt must repair. */
  readonly validationError?: string | null
  /** Author revision instructions. */
  readonly revisionInstructions?: string
  /** Version-14 repeated-defect note. */
  readonly sameDefectNote?: string
  /**
   * The run's recorded prompt version. Omitted or below 20 keeps the version-19 prompt byte for byte;
   * version 20 adds {@link BODY_DRAMA_V20}, the per-scene reference length and the de-duplicated obligation material.
   */
  readonly promptVersion?: PromptVersion
  /**
   * Host-assembled tiered memory of earlier chapters (prompt version 21 and later). Omitted keeps every earlier byte;
   * when present it is served as one compact reference material instead of the full snapshot text.
   */
  readonly memoryBrief?: string
  /**
   * Version 25 chapter rhythm. Omitted, `custom`, or any version before 25 adds no sentence, so earlier briefs stay
   * byte-identical.
   */
  readonly pacingPreset?: PacingPreset
}

/** Material section order of the reference block. A kind outside this list joins the last section. */
const MATERIAL_SECTIONS = [
  ['creative-brief', '创作简报'],
  ['brief', '创作简报'],
  ['settings', '硬事实设定卡'],
  ['settings-dimension', '硬事实设定卡'],
  ['continuity', '前章连续性'],
  ['continuity-snapshot', '前章连续性'],
  ['book-outline', '本章书纲要点'],
  ['chapter-outline', '本章场景大纲'],
  ['body', '上一版正文'],
  ['review', '评审意见'],
  ['research-evidence', '研究资料'],
] as const

/**
 * @param text - Stored research evidence text.
 * @returns Whether it states anything the writer can use. A `not-needed` plan or an empty record adds no material.
 */
export function meaningfulResearchEvidence(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed.length === 0) return false
  if (!trimmed.startsWith('{')) return true
  try {
    const parsed = JSON.parse(trimmed) as { outcome?: unknown; findings?: readonly { questionId?: unknown; conclusion?: unknown }[]; observations?: readonly unknown[] }
    if (parsed.outcome === 'not-needed' && (parsed.findings ?? []).every(finding => finding.questionId === 'research-skipped')) return false
    if ((parsed.observations ?? []).length > 0) return true
    return (parsed.findings ?? []).some(finding => typeof finding.conclusion === 'string' && finding.conclusion.trim().length > 0)
  } catch { return true }
}

/** @param value - Any text. @returns The text without one outermost Markdown code fence, when the model added one. */
function stripOuterFence(value: string): string {
  const trimmed = value.trim()
  const fenced = /^```[^\n]*\n([\s\S]*?)\n?```$/u.exec(trimmed)
  return (fenced?.[1] ?? trimmed).trim()
}

/** A whole line that is a standalone panel: 【…】. */
const PANEL_LINE = /^【[^\n]*】$/u

/**
 * Deterministic format normalisation of one body's prose. It is used both for the parsed first draft and for a
 * version-19 patch result, so a repair cannot reintroduce a wall of single line feeds or a stray 「」 pair.
 * @param text - Raw Chinese prose.
 * @returns The same prose with line feeds, Chinese quotation and paragraph breaks normalised.
 */
export function normalizeBodyProseText(text: string): string {
  const unified = text.replace(/\r\n?/gu, '\n')
  // Only the four corner-bracket characters move; 【】 panels and 《》 titles keep their form.
  const quoted = unified.replace(/「([^「」]*)」/gu, '“$1”').replace(/『([^『』]*)』/gu, '‘$1’')
  let repaired = quoted
  if (!quoted.includes('\n\n')) {
    const lines = quoted.split('\n').map(line => line.trim()).filter(line => line.length > 0)
    if (lines.length > 1) {
      let joined = lines[0]!
      for (let index = 1; index < lines.length; index++) {
        const previous = lines[index - 1]!
        const line = lines[index]!
        joined += `${PANEL_LINE.test(previous) && PANEL_LINE.test(line) ? '\n' : '\n\n'}${line}`
      }
      repaired = joined
    }
  }
  return repaired.replace(/\n{3,}/gu, '\n\n').trim()
}

/** @param values - Lines that may be empty. @returns The trimmed non-empty lines. */
function compactLines(values: readonly (string | null | undefined)[]): string[] {
  return values.flatMap(value => value === null || value === undefined || value.trim().length === 0 ? [] : [value.trim()])
}

/**
 * Version-20 per-scene reference length. The chapter-total aim is spread over the planned scenes and widened into a
 * range wide enough for one heavier confrontation and one shorter transition. It is guidance, never a new host gate.
 * @param input - Resolved prose brief.
 * @returns One Chinese sentence, or null when no scene is planned.
 */
function sceneReferenceLine(input: BodyProseInput): string | null {
  const count = input.sceneIds.length
  if (count === 0) return null
  const perScene = Math.round(input.aimWords / Math.max(1, count))
  const low = Math.max(100, Math.round(perScene * 0.8 / 100) * 100)
  const high = Math.max(low + 100, Math.round(perScene * 1.15 / 100) * 100)
  if ((input.promptVersion ?? 19) >= 26) {
    return `全章共 ${count} 场，每场参考约 ${low}–${high} 字，冲突重头戏可略重、过渡略收，并自然留出空间白描与人物内心呼吸的余地，避免沦为干瘪对白稿或整章写超上限。`
  }
  return `全章共 ${count} 场，每场参考约 ${low}–${high} 字，冲突重头戏可略重、过渡略收，避免整章写超上限。`
}

/** Markers of the version-20 dramatic `chapter-outline` feed produced by `bodyFeed`, plus the version-23 payoff line. */
const DRAMATIC_FEED_MARKERS = ['施压与赌注：', '受阻升级：', '极性反转：', '看点与反应：', '## 章末断章卡点'] as const

/** @param text - A served `chapter-outline` material. @returns Whether it is the version-20 dramatic skeleton view. */
function dramaticOutlineFeed(text: string): boolean {
  return DRAMATIC_FEED_MARKERS.some(marker => text.includes(marker))
}

/** @param input - Host-resolved prose brief. @returns The body prompt; version 20 adds the dramatic engine, version 19 and earlier keep their bytes. */
export function buildBodyProsePrompt(input: BodyProseInput): string {
  const version = input.promptVersion ?? 19
  const drama = version >= 20
  const priority: string[] = []
  if (typeof input.validationError === 'string' && input.validationError.trim().length > 0) {
    priority.push('【宿主校验错误】', input.validationError.trim())
  }
  if (input.revisionInstructions !== undefined && input.revisionInstructions.trim().length > 0) {
    priority.push('【作者修订要求】', input.revisionInstructions.trim())
  }
  if (input.sameDefectNote !== undefined && input.sameDefectNote.trim().length > 0) {
    priority.push('【重复缺陷提示】', input.sameDefectNote.trim())
  }
  const cast: string[] = []
  for (const card of input.castCards ?? []) cast.push(`- ${card.name}：${card.tell}`)
  if (input.castCardsOmitted !== undefined && input.castCardsOmitted.length > 0) cast.push(input.castCardsOmitted)
  if ((input.misreadMap ?? []).length > 0) {
    cast.push(`误读框架：${(input.misreadMap ?? []).map(entry => `${entry.sceneId} ${entry.frame}`).join('；')}`)
  }
  if ((input.uncastNames ?? []).length > 0) cast.push(`未录入人物卡的出场名：${(input.uncastNames ?? []).join('、')}`)
  const requirements = compactLines([
    priority.length === 0 ? null : '## 必须优先修正',
    ...priority,
    `本章为第 ${input.chapterNumber} 章，目标篇幅约 ${input.aimWords} 字，可接受范围 ${input.minChapterWords}–${input.maxChapterWords} 字（按中文计字：每个汉字算一字，每个英文词或数字算一字，标点与空白不计）。`,
    drama ? sceneReferenceLine(input) : null,
    input.openingIn50 === true && input.chapterNumber === 1 ? '本章是第一章，前 50 字内必须出现具体人物、具体事件与具体冲突，不要用风景或背景介绍开场。' : null,
    ...(version >= 26 ? BODY_CRAFT_V26 : BODY_CRAFT_V19),
    ...(drama ? BODY_DRAMA_V20 : []),
    ...(version >= 26 ? BODY_PUNCH_V26 : version >= 23 ? BODY_PUNCH_V23 : []),
    ...bodyPacingLines(input.promptVersion, input.pacingPreset),
    cast.length === 0 ? null : '## 人物与误读',
    ...cast,
  ])
  const obligationLines = input.obligations.filter(obligation => obligation.description.trim().length > 0)
    .map(obligation => `- ${obligation.description.trim()}`)
  // Version 20: the book-outline feed already repeats each obligation description, and the dedicated block below lists
  // the same events. When the chapter outline is the version-20 dramatic skeleton, drop only those duplicate lines from
  // that one material and keep `本章必做事件：`, so the writer still sees every obligation exactly once in sequence.
  const obligationTexts = new Set(input.obligations.map(obligation => obligation.description.trim()))
  const dedupeBookOutline = drama && obligationLines.length > 0
    && input.inputs.some(material => material.kind === 'book-outline' && material.text.trim().length > 0)
    && input.inputs.some(material => material.kind === 'chapter-outline' && dramaticOutlineFeed(material.text))
  const blocks: { readonly section: string; readonly text: string }[] = []
  const memoryBrief = input.memoryBrief?.trim() ?? ''
  if (memoryBrief.length > 0) blocks.push({ section: '跨章长期记忆', text: memoryBrief })
  for (const material of input.inputs) {
    let text = material.text.trim()
    if (text.length === 0) continue
    if (material.kind === 'research-evidence' && !meaningfulResearchEvidence(material.text)) continue
    if (dedupeBookOutline && material.kind === 'book-outline') {
      // The book feed is title, chapter purpose, then one line per obligation in that order. Drop only the trailing
      // obligation lines, and never more than the obligation count, so a purpose that happens to read the same as an
      // obligation is not lost with the duplicated event list.
      const lines = text.split('\n')
      let trailing = 0
      for (let index = lines.length - 1; index >= 0 && trailing < obligationLines.length; index--) {
        if (!obligationTexts.has(lines[index]!.trim())) break
        trailing += 1
      }
      if (trailing > 0) text = lines.slice(0, lines.length - trailing).join('\n').trim()
      if (text.length === 0) continue
    }
    blocks.push({ section: MATERIAL_SECTIONS.find(item => item[0] === material.kind)?.[1] ?? '其他资料', text })
  }
  if (obligationLines.length > 0) blocks.push({ section: '本章书纲要点', text: ['本章必做事件：', ...obligationLines].join('\n') })
  const materials: string[] = []
  // One repeated section is numbered, so two continuity snapshots stay two readable materials instead of one blob.
  const sectionNames: string[] = MATERIAL_SECTIONS.map(item => item[1])
  sectionNames.push('其他资料', '跨章长期记忆')
  for (const section of new Set(sectionNames)) {
    const group = blocks.filter(block => block.section === section)
    group.forEach((block, index) => materials.push(`## ${section}${group.length > 1 ? `（${index + 1}）` : ''}`, block.text))
  }
  const markers = input.sceneIds.map(sceneId => `=== SCENE ${sceneId} ===`)
  const output = [
    `# 输出格式（必须严格遵守）`,
    `依次输出全部 ${input.sceneIds.length} 个场景，一个都不能少、顺序不能变。每个场景以独占一行的场景标记开头；标记之后直接写这个场景的纯中文小说正文，段与段之间空一行，对白统一使用中文双引号“”。不要输出 JSON、代码围栏、前言、后记或自评。`,
    markers.join('\n'),
  ]
  return [`# 写作要求`, '', ...requirements, ...(materials.length === 0 ? [] : ['', '# 参考材料', '', ...materials]), '', ...output].join('\n')
}

/** A scene marker line: `=== SCENE <sceneId> ===`, surrounded by optional whitespace. */
const SCENE_MARKER = /^===\s*SCENE\s+([^\s=]+)\s*===$/u

/**
 * Parse the scene-marked Markdown of a version-19 body attempt into the body schema every later stage reads.
 * @param raw - Aggregated assistant text.
 * @param expected - Declared inputs, chapter number and the exact planned scene order.
 * @returns The parsed, normalised body.
 * @throws StageExecutionError `stage-malformed` when a scene is missing, out of order or empty, so the existing retry runs.
 */
export function parseBodyProseOutput(raw: string, expected: {
  readonly chapterNumber: number
  readonly inputRefs: readonly StageInputRef[]
  readonly sceneIds: readonly string[]
}): BodyOutput {
  const text = stripOuterFence(raw).replace(/\r\n?/gu, '\n')
  const scenes: { sceneId: string; lines: string[] }[] = []
  let current: { sceneId: string; lines: string[] } | null = null
  for (const line of text.split('\n')) {
    const match = SCENE_MARKER.exec(line.trim())
    if (match !== null) {
      if (current !== null) scenes.push(current)
      current = { sceneId: match[1]!, lines: [] }
    } else if (current !== null) current.lines.push(line)
  }
  if (current !== null) scenes.push(current)
  const got = scenes.map(scene => scene.sceneId)
  const wanted = [...expected.sceneIds]
  if (got.length !== wanted.length || got.some((sceneId, index) => sceneId !== wanted[index])) {
    // The wording matches the host's body admission message, so one scene-order defect reads the same on both channels.
    throw new StageExecutionError('stage-malformed', `Body must contain every planned scene in the requested order: expected [${wanted.map(sceneId => JSON.stringify(sceneId)).join(', ')}], got [${got.map(sceneId => JSON.stringify(sceneId)).join(', ')}]. The reply marks each scene with a standalone line === SCENE <sceneId> ===.`)
  }
  const parsed = scenes.map(scene => ({ sceneId: scene.sceneId, text: normalizeBodyProseText(scene.lines.join('\n')) }))
  const empty = parsed.find(scene => scene.text.length === 0)
  if (empty !== undefined) {
    throw new StageExecutionError('stage-malformed', `The body reply marked scene ${empty.sceneId} but wrote no prose after its marker.`)
  }
  return { version: 1, chapterNumber: expected.chapterNumber, inputRefs: [...expected.inputRefs], scenes: parsed }
}
