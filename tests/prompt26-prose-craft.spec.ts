/**
 * Prompt version 26: natural concise spatial sketching, organic non-visual sensory grounding, interiority pauses,
 * experience-rooted metaphors without rigid numeric quotas, optional chapter-outline `atmosphere` / `innerBeat`,
 * lightweight cross-chapter `placeAnchors` / `characterDetails` accumulation, and texture-enriching polish.
 * Versions 1–25 keep their exact prompt bytes and published schemas.
 */
import { describe, expect, it } from 'vitest'
import { BODY_CRAFT_V19, BODY_CRAFT_V26, BODY_PUNCH_V23, BODY_PUNCH_V26, buildBodyProsePrompt } from '../src/body-prose.ts'
import { POLISH_WORD_GROWTH_RATIO, validatePolishedBody } from '../src/body-polish.ts'
import { projectContinuitySnapshot } from '../src/continuity-snapshot.ts'
import { assembleTieredMemory } from '../src/memory-budget.ts'
import { nativeStageOutputSchema } from '../src/native-stage-schema.ts'
import { applyOutlinePatch, buildOutlineRepairPrompt, V26_CHAPTER_OUTLINE_PATCH_RULE } from '../src/outline-repair.ts'
import { bodyFeed, SETTINGS_FACT_CARD_V26_CHARS, settingsFactCard } from '../src/prose-view.ts'
import { StageOutputSchemas, parseContinuitySnapshot } from '../src/stage-output.ts'
import { buildStagePrompt, CURRENT_PROMPT_VERSION, PROMPT_VERSIONS, type PromptVersion } from '../src/stage-prompts.ts'

const ARTIFACT = 'artifact_00000000-0000-4000-8000-000000000001' as never
const NOVEL = 'novel_00000000-0000-4000-8000-000000000000' as never
const BASE_REQUEST = {
  novelId: NOVEL,
  inputs: [{ artifactId: ARTIFACT, sha256: '0'.repeat(64), kind: 'settings' as const, chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}

describe('Prompt v26 version registry and v1–v25 freeze', () => {
  it('advances CURRENT_PROMPT_VERSION to 26 and never leaks v26 schemas into v1–v25', () => {
    expect(CURRENT_PROMPT_VERSION).toBe(26)
    expect(PROMPT_VERSIONS.at(-1)).toBe(26)
    for (const version of PROMPT_VERSIONS.filter((v): v is PromptVersion => v < 26)) {
      const chapterSchema = JSON.stringify(nativeStageOutputSchema('chapter-outline', version))
      expect(chapterSchema, `chapter-outline v${version}`).not.toContain('"atmosphere"')
      expect(chapterSchema, `chapter-outline v${version}`).not.toContain('"innerBeat"')
      const contSchema = JSON.stringify(nativeStageOutputSchema('continuity', version))
      expect(contSchema, `continuity v${version}`).not.toContain('"placeAnchors"')
      expect(contSchema, `continuity v${version}`).not.toContain('"characterDetails"')
      const snapSchema = JSON.stringify(nativeStageOutputSchema('continuity-snapshot', version))
      expect(snapSchema, `snapshot v${version}`).not.toContain('"placeAnchors"')
      expect(snapSchema, `snapshot v${version}`).not.toContain('"characterDetails"')
    }
    const v26Chapter = JSON.stringify(nativeStageOutputSchema('chapter-outline', 26))
    expect(v26Chapter).toContain('"atmosphere"')
    expect(v26Chapter).toContain('"innerBeat"')
    const v26Cont = JSON.stringify(nativeStageOutputSchema('continuity', 26))
    expect(v26Cont).toContain('"placeAnchors"')
    expect(v26Cont).toContain('"characterDetails"')
    const v26Snap = JSON.stringify(nativeStageOutputSchema('continuity-snapshot', 26))
    expect(v26Snap).toContain('"placeAnchors"')
    expect(v26Snap).toContain('"characterDetails"')
  })
})

describe('Prompt v26 prose craft, outlines and reviews (all presets, no rigid quotas)', () => {
  it('replaces the anti-environment/interiority prohibition on v26 across every pacing preset while keeping v25 frozen', () => {
    for (const preset of ['fast-payoff', 'concept-serial', 'suspense-drama', 'custom'] as const) {
      const v26 = buildBodyProsePrompt({
        chapterNumber: 1, sceneIds: ['s1', 's2'], obligations: [], minChapterWords: 2600, maxChapterWords: 4000,
        aimWords: 3300, inputs: [], promptVersion: 26, pacingPreset: preset,
      })
      expect(v26, `preset ${preset}`).toContain('简约的两三句话立住空间')
      expect(v26, `preset ${preset}`).toContain('自由间接引语')
      expect(v26, `preset ${preset}`).toContain('绝不机械凑数')
      expect(v26, `preset ${preset}`).not.toContain('每场至少')
      expect(v26, `preset ${preset}`).not.toContain(BODY_PUNCH_V23[1]!)
      expect(v26, `preset ${preset}`).toContain(BODY_CRAFT_V26[0]!)
      expect(v26, `preset ${preset}`).toContain(BODY_PUNCH_V26[1]!)
    }
    const v25 = buildBodyProsePrompt({
      chapterNumber: 1, sceneIds: ['s1', 's2'], obligations: [], minChapterWords: 2600, maxChapterWords: 4000,
      aimWords: 3300, inputs: [], promptVersion: 25, pacingPreset: 'concept-serial',
    })
    expect(v25).toContain(BODY_CRAFT_V19[0]!)
    expect(v25).toContain(BODY_PUNCH_V23[1]!)
    expect(v25).not.toContain('简约的两三句话立住空间')
  })

  it('adds atmosphere/innerBeat guidance, review clarifications, settings seeds and v26 polish only on version 26', () => {
    const outline26 = buildStagePrompt({ ...BASE_REQUEST, kind: 'chapter-outline', promptVersion: 26 })
    expect(outline26).toContain('atmosphere')
    expect(outline26).toContain('innerBeat')
    expect(buildStagePrompt({ ...BASE_REQUEST, kind: 'chapter-outline', promptVersion: 25 })).not.toContain('innerBeat')

    const revOutline26 = buildStagePrompt({ ...BASE_REQUEST, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 26 })
    expect(revOutline26).toContain('atmosphere 与 innerBeat')
    expect(revOutline26).toContain('不属于「注水」')

    const revBody26 = buildStagePrompt({ ...BASE_REQUEST, kind: 'review', reviewedKind: 'body', promptVersion: 26 })
    expect(revBody26).toContain('v26 质感补充核查')
    expect(revBody26).toContain('永远不得判 blocking')
    expect(revBody26).toContain('不卡固定次数或比例')
    expect(buildStagePrompt({ ...BASE_REQUEST, kind: 'review', reviewedKind: 'body', promptVersion: 25 })).not.toContain('v26 质感补充核查')

    const people26 = buildStagePrompt({ ...BASE_REQUEST, kind: 'settings', promptVersion: 26, task: JSON.stringify({ dimensionCode: 'e1' }) })
    expect(people26).toContain('习惯身体信号')
    expect(people26).toContain('往事种子')
    const place26 = buildStagePrompt({ ...BASE_REQUEST, kind: 'settings', promptVersion: 26, task: JSON.stringify({ dimensionCode: 'b2' }) })
    expect(place26).toContain('固定感官锚点')
    expect(buildStagePrompt({ ...BASE_REQUEST, kind: 'settings', promptVersion: 25, task: JSON.stringify({ dimensionCode: 'b2' }) })).not.toContain('固定感官锚点')

    const cont26 = buildStagePrompt({ ...BASE_REQUEST, kind: 'continuity', promptVersion: 26 })
    expect(cont26).toContain('placeAnchors')
    expect(cont26).toContain('characterDetails')
    expect(buildStagePrompt({ ...BASE_REQUEST, kind: 'continuity', promptVersion: 25 })).not.toContain('placeAnchors')

    const polish26 = buildStagePrompt({ ...BASE_REQUEST, kind: 'polish', promptVersion: 26 })
    expect(polish26).toContain('up to 40%')
    expect(polish26).toContain('two or three concise sentences')
    const polish25 = buildStagePrompt({ ...BASE_REQUEST, kind: 'polish', promptVersion: 25 })
    expect(polish25).toContain('±15%')
    expect(polish25).not.toContain('up to 40%')
  })

  it('feeds atmosphere and innerBeat through bodyFeed and supports outline patch updates on v26', () => {
    const outline = {
      version: 1 as const,
      inputRefs: [{ artifactId: ARTIFACT }],
      chapterNumber: 1,
      title: '踩秤',
      throughLine: '周砚被压价举报，忍辱留证据',
      constraints: ['不得暴露系统'],
      obligations: [{ id: 'ob1', description: '收下举报回执' }],
      cliffhanger: '整改单拍在窗口上',
      scenes: [{
        id: 's1', purpose: '对门压价', action: '赖长顺踩秤压价并递回执', obligationIds: ['ob1'],
        pressure: '三天内凑三万', turn: '周砚拒卖反被亮回执', valueShift: '盼回款 → 陷死局',
        payoff: '围观摊贩看清赖长顺算计', atmosphere: '老铁西废品市场，彩钢瓦暴晒噼啪响、铜锈混机油味',
        innerBeat: '被踩中实话的憋屈与护住最后一点体面',
      }],
    }
    const feed = bodyFeed('chapter-outline', JSON.stringify(outline), 1)
    expect(feed).toContain('场景氛围：老铁西废品市场，彩钢瓦暴晒噼啪响、铜锈混机油味')
    expect(feed).toContain('内心拐点：被踩中实话的憋屈与护住最后一点体面')

    const patchPrompt = buildOutlineRepairPrompt({
      novelId: NOVEL, kind: 'chapter-outline', prior: outline, inputs: [], task: {}, inputRefs: outline.inputRefs, promptVersion: 26,
    })
    expect(patchPrompt).toContain(V26_CHAPTER_OUTLINE_PATCH_RULE)

    const patched = applyOutlinePatch('chapter-outline', outline, {
      version: 1,
      changes: [{ op: 'set', path: 'scenes[0].atmosphere', value: '老铁西街口，油条烟混着铜锈发酸' }],
    })
    expect(patched.scenes[0]?.atmosphere).toBe('老铁西街口，油条烟混着铜锈发酸')
  })
})

describe('Prompt v26 lightweight cross-chapter anchors, settings fact card and polish guardrail', () => {
  it('accumulates placeAnchors and characterDetails into continuity snapshots and renders them in tiered memory', () => {
    const ch1Snap = projectContinuitySnapshot({
      chapterNumber: 1,
      inputRefs: [{ artifactId: ARTIFACT }],
      bodyText: '周砚在回收站收下回执。',
      earlier: [],
      continuity: {
        characters: [{ name: '周砚', state: '欠三万场地费' }],
        obligations: [{ status: 'fulfilled', explanation: '周砚收下整改回执' }],
        timeline: [{ event: '赖长顺踩秤压价' }],
        placeAnchors: [{ place: '老铁西回收站', sensory: '彩钢瓦噼啪响、铜锈混机油味' }],
        characterDetails: [{ name: '周砚', detail: '紧张时拇指摩挲虎口伤；已用闪回：被裁员签解除协议' }],
      },
    })
    const admitted1 = parseContinuitySnapshot(ch1Snap, { inputRefs: [{ artifactId: ARTIFACT }], chapterNumber: 1 })
    expect(admitted1.placeAnchors).toEqual([{ place: '老铁西回收站', sensory: '彩钢瓦噼啪响、铜锈混机油味' }])
    expect(admitted1.characterDetails).toEqual([{ name: '周砚', detail: '紧张时拇指摩挲虎口伤；已用闪回：被裁员签解除协议' }])

    const ch2Snap = projectContinuitySnapshot({
      chapterNumber: 2,
      inputRefs: [{ artifactId: ARTIFACT }],
      bodyText: '夜里里间蚊香呛鼻，周砚进墟市签约。',
      earlier: [admitted1],
      continuity: {
        characters: [{ name: '周砚', state: '与叶青禾立契' }],
        obligations: [{ status: 'fulfilled', explanation: '签下首单交易契约' }],
        timeline: [{ event: '进入万界墟市' }],
        placeAnchors: [
          { place: '老铁西回收站', sensory: '窗口整改单被风吹得啪嗒响' },
          { place: '万界墟市', sensory: '进门外头气味骤断、青灰石板冰凉' },
        ],
        characterDetails: [{ name: '马德胜', detail: '焦虑时连翻错两回账本、烟头鞋底摁灭' }],
      },
    })
    const admitted2 = parseContinuitySnapshot(ch2Snap, { inputRefs: [{ artifactId: ARTIFACT }], chapterNumber: 2 })
    expect(admitted2.placeAnchors).toEqual([
      { place: '老铁西回收站', sensory: '彩钢瓦噼啪响、铜锈混机油味；窗口整改单被风吹得啪嗒响' },
      { place: '万界墟市', sensory: '进门外头气味骤断、青灰石板冰凉' },
    ])
    expect(admitted2.characterDetails).toHaveLength(2)

    const memory = assembleTieredMemory([admitted1, admitted2], { cast: ['周砚', '马德胜'] })
    expect(memory.renderedBrief).toContain('【场所感官锚点（可呼应变体，勿逐字照搬）】')
    expect(memory.renderedBrief).toContain('老铁西回收站：彩钢瓦噼啪响、铜锈混机油味；窗口整改单被风吹得啪嗒响')
    expect(memory.renderedBrief).toContain('万界墟市：进门外头气味骤断、青灰石板冰凉')
    expect(memory.renderedBrief).toContain('【人物细节与已用闪回（保持一致，已用闪回勿重复展开）】')
    expect(memory.renderedBrief).toContain('周砚：紧张时拇指摩挲虎口伤；已用闪回：被裁员签解除协议')
  })

  it('retains sensory and interiority seed lines in v26 settingsFactCard', () => {
    const collection = JSON.stringify({
      version: 1,
      dimensions: [{
        dimensionCode: 'e1',
        facts: [{ statement: '周砚32岁，在老铁西开废品站' }],
        contentMarkdown: '周砚的内心底色藏着从公司库管跌落到收破烂的羞耻与对合伙人的亏欠，紧张时的习惯身体信号是用拇指摩挲虎口新伤。\n\n普通长段描写没有关键词且超过五十个字这里是一段纯粹的铺垫文字用于验证不会一股脑全塞进去造成设定卡无限膨胀超限。',
      }],
    })
    const card = settingsFactCard(collection, SETTINGS_FACT_CARD_V26_CHARS, { keepTextureSeeds: true })
    expect(card).toContain('习惯身体信号')
    expect(card).toContain('内心底色')
  })

  it('allows up to +40% expansion during v26 polish while still blocking over-expansion and excessive trimming', () => {
    const baseScene = '老铁西街面晒得发白，周砚攥着铁秤沿，手心全是汗。赖长顺一脚踩在秤盘上，笑着把回执拍了下来。'
    const draft = StageOutputSchemas.body.parse({ version: 1, inputRefs: [{ artifactId: ARTIFACT }], chapterNumber: 1, scenes: [{ sceneId: 's1', text: baseScene }] })
    const grown35 = StageOutputSchemas.body.parse({
      version: 1, inputRefs: [{ artifactId: ARTIFACT }], chapterNumber: 1,
      scenes: [{ sceneId: 's1', text: `${baseScene}空气里拧着铜锈味，他胃里直抽。` }],
    })
    expect(validatePolishedBody({ draft, polished: grown35, minChapterWords: 10, maxChapterWords: 500, castNames: ['周砚', '赖长顺'], maxGrowthRatio: POLISH_WORD_GROWTH_RATIO }).ok).toBe(true)

    const grown55 = StageOutputSchemas.body.parse({
      version: 1, inputRefs: [{ artifactId: ARTIFACT }], chapterNumber: 1,
      scenes: [{ sceneId: 's1', text: `${baseScene}${baseScene.slice(0, 30)}` }],
    })
    const rejectedHigh = validatePolishedBody({ draft, polished: grown55, minChapterWords: 10, maxChapterWords: 500, maxGrowthRatio: POLISH_WORD_GROWTH_RATIO })
    expect(rejectedHigh.ok).toBe(false)
    if (!rejectedHigh.ok) expect(rejectedHigh.instruction).toContain('-20% 至 +40%')

    const trimmed30 = StageOutputSchemas.body.parse({
      version: 1, inputRefs: [{ artifactId: ARTIFACT }], chapterNumber: 1,
      scenes: [{ sceneId: 's1', text: '周砚攥着秤沿，赖长顺把回执拍了下来。' }],
    })
    const rejectedLow = validatePolishedBody({ draft, polished: trimmed30, minChapterWords: 10, maxChapterWords: 500, maxGrowthRatio: POLISH_WORD_GROWTH_RATIO })
    expect(rejectedLow.ok).toBe(false)
    if (!rejectedLow.ok) expect(rejectedLow.reasons.join('\n')).toContain('缩减')
  })
})
