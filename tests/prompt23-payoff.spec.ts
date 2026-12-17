/**
 * Version 23 is the high-density hook, gag and opponent-reaction engine on top of the version-20 drama engine.
 *
 * These cases freeze every version-22 prompt byte and published schema, prove that versions 1–22 never carry the version
 * 23 payoff instruction, prove that version 23 publishes the optional scene `payoff` on every hook/scene-cast
 * combination, check the readable dramatic feed line, and run the host drama gate end to end: a missing
 * `scenes[0].payoff` is sent back and patched in place on version 23, while version 22 never checks it.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { BODY_PUNCH_V23, buildBodyProsePrompt } from '../src/body-prose.ts'
import { nativeStageOutputSchema } from '../src/native-stage-schema.ts'
import { buildOutlineRepairPrompt, OUTLINE_PATCH_REQUIREMENT, V23_CHAPTER_OUTLINE_PATCH_RULE } from '../src/outline-repair.ts'
import { bodyFeed } from '../src/prose-view.ts'
import { buildStagePrompt, CURRENT_PROMPT_VERSION, PROMPT_VERSIONS, type PromptVersion } from '../src/stage-prompts.ts'
import { StageOutputSchemas } from '../src/stage-output.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')
const source = { artifactId: 'artifact_00000000-0000-4000-8000-000000000001' as never }
const base = {
  novelId: 'novel_00000000-0000-4000-8000-000000000000' as never,
  inputs: [{ artifactId: source.artifactId, sha256: '0'.repeat(64), kind: 'settings' as const, chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}

/** SHA-256 of the pre-change version-22 prompts and schemas: version 23 must add no byte to any of them. */
const frozenV22 = {
  'book-outline': '0c5e04c359b25dc0baae6ba21dd60762459e7ac56377ba8809696cd353494b10',
  'chapter-outline': '5d4a2a0d2a3efde0f1bc40d532508683a6aeaefc5ab06f1a3f7584a7c1c8d415',
  'review-chapter-outline': '926ce8a7519fb76ecba3adff0f6e7af1496514a39abcebf97ba48f272c6d0072',
  'review-book-outline': 'defb0c235ef4dd9c40372708d30cc19db7d656fcfff818cd6387f07d9dc81b81',
  body: 'c390c1cd6dd5eca27b483781f8da42d50336ba0ea2cf79ba20b172028bb1bb68',
  'body-prose': '9eff94cfc7c9e0ec667e1457cb8173994cecd944c69ff6e8373b61f49d8d0c7a',
  'outline-repair': 'ece6f95b7090978255c6078d6dee7835905f3d15a8e76ce8595d57c54989f5f8',
  'schema-book-outline': '71211436512f4cf8baaffb37e3032ae46d7e55df5b74f3fea251dcea53ffa0cf',
  'schema-chapter-outline': 'fa0b1a7736dbd648cf8c2c733b5c610b93ea8801da7176786d81f1f315966071',
  'schema-review': '2b3bd519711c14054a94c9ef0eb69472326208a8429c08e92123f0df8668f230',
  'schema-body': '6c0ef85a1d689f3cf85203fc4ee63a9ac4843c52e9e35d430685b94e8426a5fa',
} as const

/** A version-20 admitted chapter outline used only to freeze the version-22 outline-repair prompt. */
const v20Outline = {
  version: 1 as const, inputRefs: [source], chapterNumber: 1, title: '雾港', throughLine: '林澜去确认航标。',
  constraints: ['保持已知信息。'], obligations: [{ id: 'signal-1', description: '记录第一处。' }],
  scenes: [{ id: 'scene-1', purpose: '确认航道。', action: '林澜记下第一处灯光。', obligationIds: ['signal-1'],
    pressure: '港务长扣住验丹记录。', turn: '第一次递谱被驳回。', valueShift: '被堵在门外 → 换来登船核对。' }],
  cliffhanger: '门外脚步停住。',
}

/** The version-19+ prose brief used to freeze the version-22 body prompt. */
function bodyBrief(promptVersion: PromptVersion): string {
  return buildBodyProsePrompt({
    chapterNumber: 1, sceneIds: ['s1', 's2'], obligations: [{ id: 'o1', description: '林澜核对航标' }],
    minChapterWords: 3000, maxChapterWords: 5000, aimWords: 4000,
    inputs: [{ kind: 'book-outline', text: '第1章 标题\n林澜核对航标' }, { kind: 'chapter-outline', text: '林澜走向航标' }],
    promptVersion,
  })
}

function outlineRepairPrompt(promptVersion: 22 | 23): string {
  return buildOutlineRepairPrompt({
    novelId: 'novel_00000000-0000-4000-8000-000000000000', kind: 'chapter-outline', prior: v20Outline,
    inputs: [{ artifactId: source.artifactId, kind: 'chapter-outline', chars: 120 }],
    task: { kind: 'chapter-outline', chapterNumber: 1, validationError: 'x' }, inputRefs: [source], promptVersion,
  })
}

/** Version-23-only wording. The bare English word `payoff` predates version 23, so the field instruction is the marker. */
const PAYOFF_MARKERS = ['scenes[i].payoff', 'payoff：', '看点与反应：', '反水章', '反独角戏', '看点密度硬核查四'] as const
/** Version-23 body-brief wording. */
const PUNCH_MARKERS = ['文艺哑剧', '眼底掠过一丝什么', '反注水', '微表情崩坏'] as const

describe('version 23 stays rebuildable while version 24 is the new run version', () => {
  it('records version 24 for new runs and keeps version 23 rebuildable', () => {
    expect(CURRENT_PROMPT_VERSION).toBe(24)
    expect(PROMPT_VERSIONS).toContain(23)
    expect(PROMPT_VERSIONS).toContain(24)
    expect(PROMPT_VERSIONS.at(-1)).toBe(24)
    expect([...PROMPT_VERSIONS]).toEqual([...PROMPT_VERSIONS].sort((left, right) => left - right))
    expect(new Set(PROMPT_VERSIONS).size).toBe(PROMPT_VERSIONS.length)
  })

  it('rebuilds every version-22 prompt and repair prompt byte for byte', () => {
    expect(sha256(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 22 }))).toBe(frozenV22['book-outline'])
    expect(sha256(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 22 }))).toBe(frozenV22['chapter-outline'])
    expect(sha256(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 22 }))).toBe(frozenV22['review-chapter-outline'])
    expect(sha256(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: 22 }))).toBe(frozenV22['review-book-outline'])
    expect(sha256(buildStagePrompt({ ...base, kind: 'body', promptVersion: 22 }))).toBe(frozenV22.body)
    expect(sha256(bodyBrief(22))).toBe(frozenV22['body-prose'])
    expect(sha256(outlineRepairPrompt(22))).toBe(frozenV22['outline-repair'])
  })

  it('publishes the version-22 chapter-outline schema byte for byte, with no payoff', () => {
    for (const [kind, hash] of [
      ['book-outline', frozenV22['schema-book-outline']],
      ['chapter-outline', frozenV22['schema-chapter-outline']],
      ['review', frozenV22['schema-review']],
      ['body', frozenV22['schema-body']],
    ] as const) expect(sha256(JSON.stringify(nativeStageOutputSchema(kind, 22))), kind).toBe(hash)
    expect(JSON.stringify(nativeStageOutputSchema('chapter-outline', 22))).not.toContain('"payoff"')
  })

  it('adds no version-23 sentence to any version before 23', () => {
    for (const version of PROMPT_VERSIONS.filter(version => version < 23)) {
      const book = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: version })
      const chapter = buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: version })
      const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: version })
      const body = buildStagePrompt({ ...base, kind: 'body', promptVersion: version })
      for (const prompt of [book, chapter, review, body]) {
        for (const marker of PAYOFF_MARKERS) expect(prompt, `v${version} ${marker}`).not.toContain(marker)
      }
      for (const marker of ['开篇即撞冲突', '没有对手戏的苦情过渡', '独自跑酷', '大殿上的礼貌开会', '让读者记得住的核心看点']) {
        expect(book, `v${version} ${marker}`).not.toContain(marker)
      }
      if (version >= 19) {
        const prose = bodyBrief(version)
        for (const marker of PUNCH_MARKERS) expect(prose, `prose v${version} ${marker}`).not.toContain(marker)
        expect(prose).not.toContain(BODY_PUNCH_V23[0]!)
      }
      for (const kind of ['book-outline', 'chapter-outline', 'review', 'body'] as const) {
        expect(JSON.stringify(nativeStageOutputSchema(kind, version)), `schema v${version} ${kind}`).not.toContain('"payoff"')
      }
    }
  })
})

describe('version 23 asks for high-density hooks and opponent reactions', () => {
  it('opens the book on a collision and designs one memorable payoff per chapter', () => {
    const book = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 23 })
    expect(book).toContain('开篇即撞冲突')
    expect(book).toContain('没有对手戏的苦情过渡')
    expect(book).toContain('独自跑酷')
    expect(book).toContain('纯背景介绍')
    expect(book).toContain('大殿上的礼貌开会')
    expect(book).toContain('每章必须设计至少 1 个让读者记得住的核心看点、爽点、反转或喜剧包袱')
    expect(book).toContain('当众兑现或在正面交锋里落地')
    expect(book).toContain('有人在场见证或正面硬碰的现场')
    expect(book).toContain('事后复盘或独角戏')
    expect(book).toContain('平铺直叙的流水账')
    // Every earlier planning rule survives underneath the version-23 sentences.
    expect(book).toContain('每章必须形成一条完整的情绪波浪')
    expect(book).toContain('## 故事简介')
  })

  it('fills a per-scene payoff and forbids a whole-chapter monologue or polite meeting', () => {
    const chapter = buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 23 })
    expect(chapter).toContain('每场必须填写精炼短句 payoff')
    expect(chapter).toContain('对手或围观者的具象破防、变脸或行动反应')
    expect(chapter).toContain('约 15–60 字')
    expect(chapter).toContain('反水章')
    expect(chapter).toContain('反独角戏')
    expect(chapter).toContain('至少 1 场必须有来有往的正面交锋或当众反差兑现')
    expect(chapter).toContain('主角独角戏')
    expect(chapter).toContain('纯开会扯皮')
    expect(chapter).toContain('纯算小账走过场')
    expect(chapter).toContain('把书名硬塞进角色的官方文书或台词里造成出戏')
    // The version-20 skeleton and the version-19 plan rules survive.
    expect(chapter).toContain('每场必须填写精炼短句 pressure')
    expect(chapter).toContain('全章必须填写 cliffhanger')
    expect(chapter).toContain('每场 action 严控 80–160 字')
  })

  it('adds the fourth blocking editor-in-chief density check to a chapter-outline review', () => {
    const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 23 })
    expect(review).toContain('总编级看点密度硬核查四')
    expect(review).toContain('没有对手戏的独角戏')
    expect(review).toContain('纯开会客套扯皮')
    expect(review).toContain('各场 payoff 空泛敷衍')
    expect(review).toContain('低烈度日常琐事')
    expect(review).toContain('判 blocking')
    expect(review).toContain('把关键爆点拉到正面交锋或当众见证现场')
    // Version 19 still governs: a plan is not prose and never needs spoken lines or sensory padding.
    expect(review).toContain('绝不要求往章纲里补整句台词原话或感官铺陈')
    expect(review).toContain('本稿是章节大纲（chapter-outline），不是正文（body）')
    expect(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 22 })).not.toContain('总编级看点密度硬核查四')
  })

  it('adds the anti-mime and high-density body brief only on version 23', () => {
    const body = bodyBrief(23)
    for (const line of BODY_PUNCH_V23) expect(body).toContain(line)
    expect(body).toContain('打破“文艺哑剧”')
    expect(body).toContain('微表情崩坏、变脸、手抖、腿软、抢着赔礼、脑补失控')
    expect(body).toContain('严禁用“眼底掠过一丝什么”这类冷冰冰的一笔带过敷衍高潮')
    expect(body).toContain('高密度开场与反注水')
    expect(body).toContain('不拿大段天气、赶路或干坐心理独白垫字数')
    expect(body).toContain('把书名硬塞进角色的官方文书或台词里造成出戏')
    // The version-19/20 brief survives underneath.
    expect(body).toContain('反和平收口铁律')
    expect(body).not.toBe(bodyBrief(22))
  })

  it('publishes the optional payoff on version 23 for every hook and scene-cast combination', () => {
    const v23 = JSON.stringify(nativeStageOutputSchema('chapter-outline', 23))
    expect(v23).toContain('"payoff"')
    expect(v23).toContain('opponent or witness concrete reaction/breakdown')
    for (const options of [{}, { hookRotation: false }, { sceneCast: false }, { hookRotation: false, sceneCast: false }]) {
      const schema = JSON.stringify(nativeStageOutputSchema('chapter-outline', 23, options))
      expect(schema, JSON.stringify(options)).toContain('"payoff"')
      const legacy = JSON.stringify(nativeStageOutputSchema('chapter-outline', 22, options))
      expect(legacy, JSON.stringify(options)).not.toContain('"payoff"')
    }
    // Admission keeps the historical outline unchanged and accepts a version-23 payoff.
    const historical = { version: 1, inputRefs: [source], chapterNumber: 1, title: 't', throughLine: 'x', constraints: [], obligations: [],
      scenes: [{ id: 's1', purpose: 'p', action: 'a', obligationIds: [] }] }
    expect(StageOutputSchemas['chapter-outline'].parse(historical)).toEqual(historical)
    const paid = { ...historical, scenes: [{ ...historical.scenes[0]!, payoff: '对手脸色发绿，抬手把账册推了回来。' }] }
    expect(StageOutputSchemas['chapter-outline'].parse(paid)).toEqual(paid)
  })

  it('carries the version-23 payoff into the outline patch prompt and keeps version 22 on the version-20 rule', () => {
    expect(outlineRepairPrompt(23)).toContain(V23_CHAPTER_OUTLINE_PATCH_RULE)
    expect(outlineRepairPrompt(23)).toContain('scenes[i].payoff')
    expect(outlineRepairPrompt(23)).toContain('严禁把场景改回主角独角戏、纯开会客套扯皮或纯算小账走过场')
    expect(outlineRepairPrompt(22)).not.toContain(V23_CHAPTER_OUTLINE_PATCH_RULE)
    expect(outlineRepairPrompt(22)).not.toContain('scenes[i].payoff')
    expect(outlineRepairPrompt(22)).toContain('scenes[i].pressure')
  })
})

describe('version-23 readable chapter outline', () => {
  const legacyScene = { id: 'chapter-1-scene-1', purpose: '在柜台前拿到验丹记录。', action: '林澜递上灯谱，被王掌柜驳回。', obligationIds: ['signal-1'] }
  const legacyOutline = {
    version: 1, inputRefs: [source], chapterNumber: 1, title: '试丹', throughLine: '林澜要拿到验丹记录，却先被堵在门外。',
    constraints: ['保持林澜已知的信息边界。'], obligations: [{ id: 'signal-1', description: '林澜核对第一处航标。' }],
    scenes: [legacyScene],
  }
  const payoff = '王掌柜脸色由红转白，抢着把验丹簿推过柜台，手指在封面上抖得压不住。'

  it('renders one readable payoff line in the dramatic feed', () => {
    const outline = {
      ...legacyOutline,
      cliffhanger: '验丹簿刚翻到关键一页，门外脚步声停住。',
      scenes: [{ ...legacyScene, pressure: '港务长扣住验丹记录。', turn: '第一次递灯谱被驳回。', valueShift: '被堵在门外 → 借潮声换来登船机会。', payoff }],
    }
    const feed = bodyFeed('chapter-outline', JSON.stringify(outline), 1)
    expect(feed).toContain(`看点与反应：${payoff}`)
    // The payoff sits after the polarity flip and before the action line of the same scene.
    expect(feed.indexOf('看点与反应：')).toBeGreaterThan(feed.indexOf('极性反转：'))
    expect(feed.indexOf('看点与反应：')).toBeLessThan(feed.indexOf('动作要点：'))
    expect(bodyFeed('chapter-outline', JSON.stringify(outline), 2)).toBe(JSON.stringify(outline))
  })

  it('treats a payoff-only outline as dramatic and keeps a payoff-free outline byte for byte', () => {
    const payoffOnly = { ...legacyOutline, scenes: [{ ...legacyScene, payoff }] }
    const feed = bodyFeed('chapter-outline', JSON.stringify(payoffOnly), 1)
    expect(feed).toContain(`看点与反应：${payoff}`)
    expect(feed).toContain('### 场景 chapter-1-scene-1')
    expect(bodyFeed('chapter-outline', JSON.stringify(legacyOutline), 1)).toBe(
      '试丹\n林澜要拿到验丹记录，却先被堵在门外。\n林澜核对第一处航标。\n在柜台前拿到验丹记录。\n林澜递上灯谱，被王掌柜驳回。')
  })
})

/** @returns The chapter-outline stages that were sent back with a host validation error. */
function gatedOutlineStages(stages: ReadonlyMap<string, WritingFixtureStage>): WritingFixtureStage[] {
  return [...stages.values()].filter(stage => stage.kind === 'chapter-outline' && stage.task?.validationError != null)
}

/** @param outline - A parsed chapter outline. @returns The same outline with the first scene's payoff removed. */
function withoutPayoff(output: unknown): object {
  const outline = StageOutputSchemas['chapter-outline'].parse(output)
  const { payoff: _payoff, ...scene } = outline.scenes[0]!
  return { ...outline, scenes: [scene] }
}

describe('host version-23 payoff gate', () => {
  it('sends back an outline missing scenes[0].payoff and patches it in place', { timeout: 180_000 }, async () => {
    const payoff = '王掌柜脸色发绿，抢着把验丹簿推过柜台，手抖得压不住封面。'
    const fixture = await useWritingFixture({
      intervene(stage: WritingFixtureStage, output: object) {
        // The gate keeps the admitted plan, so the repair is one patch that restores exactly the missing payoff path.
        if (stage.data.kind === 'chapter-outline' && stage.data.requirements.includes(OUTLINE_PATCH_REQUIREMENT)) {
          return { version: 1, changes: [{ op: 'set', path: 'scenes[0].payoff', value: payoff }] }
        }
        if (stage.kind !== 'chapter-outline' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
        return withoutPayoff(output)
      },
    })
    // Pinned to version 23 so this gate stays an exact version-23 proof after version 24 becomes the new-run default.
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 23, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
    expect(outcome.value.promptVersion).toBe(23)
    const gated = gatedOutlineStages(fixture.stages)
    expect(gated).toHaveLength(1)
    const patchStage = gated[0]!
    expect(patchStage.task!.validationError).toContain('dramatic skeleton at scenes[0].payoff.')
    expect(patchStage.task!.validationError).not.toContain('scenes[0].pressure')
    expect(patchStage.task!.validationError).not.toContain('scenes[0].turn')
    expect(patchStage.task!.validationError).not.toContain('scenes[0].cliffhanger')
    if (patchStage.data.kind !== 'chapter-outline') throw new Error('The gated stage is not a chapter outline')
    expect(patchStage.data.requirements).toContain(OUTLINE_PATCH_REQUIREMENT)
    expect(patchStage.prompt).toContain(V23_CHAPTER_OUTLINE_PATCH_RULE)
    expect(patchStage.prompt).toContain('scenes[i].payoff')
    expect(outcome.value.attempts.filter(attempt => attempt.key.startsWith('chapter-outline/1/candidate/') && !attempt.key.includes('/review')).length).toBe(2)
    const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'chapter-outline')
    if (head === undefined) throw new Error('Chapter outline was not applied')
    const applied = StageOutputSchemas['chapter-outline'].parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: head.artifact.id }).text))
    expect(applied.scenes[0]!.payoff).toBe(payoff)
  })

  it('never applies the payoff gate to a version-22 chapter outline', { timeout: 180_000 }, async () => {
    const fixture = await useWritingFixture({
      intervene(stage: WritingFixtureStage, output: object) {
        if (stage.kind !== 'chapter-outline' || stage.task?.validationError != null) return output
        return withoutPayoff(output)
      },
    })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 22, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
    expect(outcome.value.promptVersion).toBe(22)
    expect(gatedOutlineStages(fixture.stages)).toEqual([])
    const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'chapter-outline')
    if (head === undefined) throw new Error('Chapter outline was not applied')
    const applied = StageOutputSchemas['chapter-outline'].parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: head.artifact.id }).text))
    expect(applied.scenes[0]!.payoff).toBeUndefined()
  })
})
