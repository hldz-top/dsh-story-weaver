/**
 * Version 20 is the dramatic tension engine on top of the version-19 chassis.
 *
 * These cases freeze every version-19 prompt byte, prove that the version-20 chapter-outline schema publishes the
 * dramatic skeleton while version 19 never does, run the host drama gate end to end through an outline patch, prove the
 * body brief carries the anti-RLHF rule and per-scene reference length, prove the body-repair paragraph anchors, and pin
 * the readable outline projection. Version 19 keeps its bytes and its schema.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { artifactMarkdown } from '../src/artifact-markdown.ts'
import { BODY_CRAFT_V19, BODY_DRAMA_V20, buildBodyProsePrompt } from '../src/body-prose.ts'
import { buildBodyRepairPrompt, V19_PROSE_RULE, V20_PROSE_RULE } from '../src/body-repair.ts'
import { parseArtifactId, parseNovelId, type Artifact } from '../src/contracts.ts'
import { nativeStageOutputSchema } from '../src/native-stage-schema.ts'
import { buildOutlineRepairPrompt, OUTLINE_PATCH_REQUIREMENT, V20_CHAPTER_OUTLINE_PATCH_RULE } from '../src/outline-repair.ts'
import { bodyFeed } from '../src/prose-view.ts'
import { buildStagePrompt, CURRENT_PROMPT_VERSION, PROMPT_VERSIONS } from '../src/stage-prompts.ts'
import { parseChapterOutlineOutput, StageOutputSchemas } from '../src/stage-output.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')
const source = { artifactId: parseArtifactId('artifact_00000000-0000-4000-8000-000000000001') }
const base = {
  novelId: 'novel_00000000-0000-4000-8000-000000000000' as never,
  inputs: [{ artifactId: source.artifactId, sha256: '0'.repeat(64), kind: 'settings' as const, chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}

/** A version-19 admitted chapter outline and body used only to freeze their repair prompts. */
const v19Outline = {
  version: 1 as const, inputRefs: [source], chapterNumber: 1, title: '雾港',
  throughLine: '林澜去确认航标。\n\n她带回记录。',
  constraints: ['保持已知信息。'], obligations: [{ id: 'signal-1', description: '记录第一处。' }],
  scenes: [{ id: 'scene-1', purpose: '确认航道。', action: '林澜记下第一处灯光。\n下一句仍留在这一场。', obligationIds: ['signal-1'] }],
  stateNotes: ['灯塔在港外。'],
}
const v19Body = {
  version: 1 as const, inputRefs: [source], chapterNumber: 1,
  scenes: [{ sceneId: 'scene-1', text: '  甲段。  \n\n乙段不变。\n\n丙段。' }, { sceneId: 'scene-2', text: '第二场不动。' }],
}

/** SHA-256 of the version-19 prompts. Version 20 must add no byte and no schema field to any of them. */
const frozenV19 = {
  'book-outline': 'ebe2e918ee46f5a5f87826cb50cde16c67e4e5707e1839af5ee3ba6997daa729',
  'chapter-outline': '8ef768244ea4ae58c23aa1defcbf054eb5c3b6098821d07ed81b7db8feee1da2',
  'review-chapter-outline': 'd3b9e3687875471121be4b6795d0fdf361bb008a7b42532ed2da4eeff369565a',
  'body-prose': '8e8251fe7bcb3dc8dc62b29c0b99dc91802ab3df6e97a8818cae543b9bf9126f',
  'outline-repair': 'b262dbafe6c0eed6a4c14c99d0f36c198b6bb802b5bc5b3b7e367c9aa29158e1',
  'body-repair': '51a7a585908ad517192119dc2a5fdd79d03a5cd015be0f1c41eae0d63d3796fa',
} as const

/** The version-19 body brief those bytes belong to. */
function bodyBrief(promptVersion?: 19 | 20): string {
  return buildBodyProsePrompt({
    chapterNumber: 1, sceneIds: ['s1', 's2'], obligations: [{ id: 'o1', description: '林澜核对航标' }],
    minChapterWords: 3000, maxChapterWords: 5000, aimWords: 4000,
    inputs: [{ kind: 'book-outline', text: '第1章 标题\n林澜核对航标' }, { kind: 'chapter-outline', text: '林澜走向航标' }],
    ...(promptVersion === undefined ? {} : { promptVersion }),
  })
}

describe('version 19 is frozen by version 20', () => {
  it('rebuilds every version-19 prompt byte for byte and leaves version 22 as the new run version', () => {
    expect(CURRENT_PROMPT_VERSION).toBe(22)
    expect(PROMPT_VERSIONS).toContain(20)
    expect(PROMPT_VERSIONS.at(-1)).toBe(22)
    expect(sha256(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 19 }))).toBe(frozenV19['book-outline'])
    expect(sha256(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 19 }))).toBe(frozenV19['chapter-outline'])
    expect(sha256(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 19 }))).toBe(frozenV19['review-chapter-outline'])
    expect(sha256(bodyBrief(19))).toBe(frozenV19['body-prose'])
    expect(sha256(buildOutlineRepairPrompt({
      novelId: 'novel_00000000-0000-4000-8000-000000000000', kind: 'chapter-outline', prior: v19Outline,
      inputs: [{ artifactId: source.artifactId, kind: 'chapter-outline', chars: 120 }],
      task: { kind: 'chapter-outline', chapterNumber: 1, validationError: 'x' }, inputRefs: [source], promptVersion: 19,
    }))).toBe(frozenV19['outline-repair'])
    expect(sha256(buildBodyRepairPrompt({
      novelId: 'novel_00000000-0000-4000-8000-000000000000', prior: v19Body,
      inputs: [{ artifactId: source.artifactId, kind: 'body', chars: 40 }],
      task: { kind: 'body', chapterNumber: 1, validationError: 'x' }, inputRefs: [source],
    }, 19))).toBe(frozenV19['body-repair'])
  })

  it('adds the version-20 sentences only to the version-20 prompts', () => {
    const book = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 20 })
    expect(book).toContain('每章必须形成一条完整的情绪波浪')
    expect(book).toContain('严禁把整章安排成一路顺风、没有阻力的流水账或种田记账')
    expect(book).toContain('大爽点兑现之前，必须先拉满压迫、赌注与代价')
    expect(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 19 })).not.toContain('每章必须形成一条完整的情绪波浪')

    const chapter = buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 20 })
    // Every version-19 rule survives into version 20.
    expect(chapter).toContain('每场 action 严控 80–160 字')
    expect(chapter).toContain('宿主硬上限 240 字')
    expect(chapter).toContain('constraints 最多 5 条硬红线')
    expect(chapter).toContain('创作简报指定的开局设定（如穿越/前世来历）与每章硬性配额')
    expect(chapter).toContain('严禁在章纲里写死整句台词原话或逐拍微动作')
    // Version 20 adds the skeleton.
    expect(chapter).toContain('每场必须填写精炼短句 pressure')
    expect(chapter).toContain('turn（至少一次尝试受阻或事态升级的 Try-Fail / Yes-But / No-And 转折，严禁一回合速通）')
    expect(chapter).toContain('valueShift（进场状态 → 离场状态的极性翻转')
    expect(chapter).toContain('禁止连续两场同向一路顺风')
    expect(chapter).toContain('全章必须填写 cliffhanger（章末断章卡点）')
    expect(chapter).toContain('严禁和平收口、体面散场或用次日计划收尾')
    expect(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 19 })).not.toContain('每场必须填写精炼短句 pressure')

    const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 20 })
    expect(review).toContain('总编级张力硬核查一')
    expect(review).toContain('总编级张力硬核查二')
    expect(review).toContain('总编级张力硬核查三')
    expect(review).toContain('判 blocking')
    expect(review).toContain('绝不要求往章纲里补整句台词原话或感官描写')
    // The version-19 "a plan is not prose" rule stays underneath.
    expect(review).toContain('本稿是章节大纲（chapter-outline），不是正文（body）')
    expect(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 19 })).not.toContain('总编级张力硬核查一')
  })
})

describe('version-20 chapter-outline schema', () => {
  it('publishes pressure, turn, valueShift and cliffhanger on version 20 only', () => {
    const v20 = JSON.stringify(nativeStageOutputSchema('chapter-outline', 20))
    for (const field of ['pressure', 'turn', 'valueShift', 'cliffhanger']) expect(v20, field).toContain(`"${field}"`)
    const v19 = JSON.stringify(nativeStageOutputSchema('chapter-outline', 19))
    for (const field of ['pressure', 'turn', 'valueShift', 'cliffhanger']) expect(v19, field).not.toContain(`"${field}"`)
    // The scene-cast switch stays orthogonal: every combination publishes the dramatic skeleton.
    for (const options of [{}, { hookRotation: false }, { sceneCast: false }, { hookRotation: false, sceneCast: false }]) {
      const schema = JSON.stringify(nativeStageOutputSchema('chapter-outline', 20, options))
      for (const field of ['pressure', 'turn', 'valueShift', 'cliffhanger']) expect(schema, `${JSON.stringify(options)} ${field}`).toContain(`"${field}"`)
    }
  })

  it('reads back a historical version-19 outline and accepts a version-20 outline', () => {
    const historical = { version: 1, inputRefs: [source], chapterNumber: 1, title: 't', throughLine: 'x', constraints: [], obligations: [],
      scenes: [{ id: 's1', purpose: 'p', action: 'a', obligationIds: [] }] }
    expect(StageOutputSchemas['chapter-outline'].parse(historical)).toEqual(historical)
    expect(parseChapterOutlineOutput(historical, { inputRefs: [source], chapterNumber: 1, obligationIds: [] }).scenes).toHaveLength(1)
    const dramatic = { ...historical, cliffhanger: '门外脚步停住。',
      scenes: [{ ...historical.scenes[0]!, pressure: '赌注是被逐出港口。', turn: '第一次递谱被驳回。', valueShift: '被堵在门外 → 换来登船核对。' }] }
    expect(StageOutputSchemas['chapter-outline'].parse(dramatic)).toEqual(dramatic)
  })
})

/** @returns The chapter-outline stages that were sent back with a host validation error. */
function gatedOutlineStages(stages: ReadonlyMap<string, WritingFixtureStage>): WritingFixtureStage[] {
  return [...stages.values()].filter(stage => stage.kind === 'chapter-outline' && stage.task?.validationError != null)
}

describe('host drama gate', () => {
  it('sends back an outline missing a scene turn and the cliffhanger, then patches both in place', { timeout: 180_000 }, async () => {
    const fixture = await useWritingFixture({
      intervene(stage: WritingFixtureStage, output: object) {
        // A version-20 outline patch restores exactly the missing paths, which proves the gate kept the admitted plan.
        if (stage.data.kind === 'chapter-outline' && stage.data.requirements.includes(OUTLINE_PATCH_REQUIREMENT)) {
          return {
            version: 1,
            changes: [
              { op: 'set', path: 'scenes[0].turn', value: '第一次递灯谱被驳回，改口试探又引起怀疑，事态反而更紧。' },
              { op: 'set', path: 'cliffhanger', value: '验丹簿刚翻到关键一页，门外脚步声停住，有人叫了林澜的名字。' },
            ],
          }
        }
        if (stage.kind !== 'chapter-outline' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
        const outline = StageOutputSchemas['chapter-outline'].parse(output)
        const { turn: _turn, ...scene } = outline.scenes[0]!
        const { cliffhanger: _cliffhanger, ...rest } = outline
        return { ...rest, scenes: [scene] }
      },
    })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
    expect(outcome.value.promptVersion).toBe(22)
    const gated = gatedOutlineStages(fixture.stages)
    expect(gated).toHaveLength(1)
    const patchStage = gated[0]!
    expect(patchStage.task!.validationError).toContain('version-20 dramatic skeleton')
    expect(patchStage.task!.validationError).toContain('scenes[0].turn')
    expect(patchStage.task!.validationError).toContain('cliffhanger')
    expect(patchStage.task!.validationError).not.toContain('scenes[0].pressure')
    // The repair stays a patch on the admitted outline and receives the version-20 patch rule.
    if (patchStage.data.kind !== 'chapter-outline') throw new Error('The gated stage is not a chapter outline')
    expect(patchStage.data.requirements).toContain(OUTLINE_PATCH_REQUIREMENT)
    expect(patchStage.prompt).toContain(V20_CHAPTER_OUTLINE_PATCH_RULE)
    expect(patchStage.prompt).toContain('scenes[i].pressure')
    expect(patchStage.prompt).toContain('scenes[i].turn')
    expect(patchStage.prompt).toContain('scenes[i].valueShift')
    expect(patchStage.prompt).toContain('cliffhanger')
    expect(outcome.value.attempts.filter(attempt => attempt.key.startsWith('chapter-outline/1/candidate/') && !attempt.key.includes('/review')).length).toBe(2)
    const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'chapter-outline')
    if (head === undefined) throw new Error('Chapter outline was not applied')
    const applied = StageOutputSchemas['chapter-outline'].parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: head.artifact.id }).text))
    expect(applied.scenes[0]!.turn).toBe('第一次递灯谱被驳回，改口试探又引起怀疑，事态反而更紧。')
    expect(applied.cliffhanger).toBe('验丹簿刚翻到关键一页，门外脚步声停住，有人叫了林澜的名字。')
  })

  it('never applies the drama gate to a version-19 chapter outline', { timeout: 180_000 }, async () => {
    const fixture = await useWritingFixture()
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 19, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
    expect(outcome.value.promptVersion).toBe(19)
    expect(gatedOutlineStages(fixture.stages)).toEqual([])
    const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'chapter-outline')
    if (head === undefined) throw new Error('Chapter outline was not applied')
    const applied = StageOutputSchemas['chapter-outline'].parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: head.artifact.id }).text))
    expect(applied.cliffhanger).toBeUndefined()
    expect(applied.scenes[0]!.pressure).toBeUndefined()
  })
})

/** A version-20 chapter outline with the dramatic skeleton filled. */
const dramaticOutline = {
  version: 1, inputRefs: [source], chapterNumber: 1, title: '试丹', throughLine: '林澜要拿到验丹记录，却先被堵在门外。',
  constraints: ['保持林澜已知的信息边界。'], obligations: [{ id: 'signal-1', description: '林澜核对第一处航标。' }],
  scenes: [{
    id: 'chapter-1-scene-1', purpose: '在柜台前拿到验丹记录。', action: '林澜递上灯谱，被王掌柜驳回，只好借潮声换一次登船核对。', obligationIds: ['signal-1'],
    pressure: '港务长扣住验丹记录，拿不到证据林澜就交不了差。', turn: '第一次递灯谱被驳回，改口试探反而引起怀疑。', valueShift: '被堵在门外 → 借潮声换来登船机会。',
  }],
  cliffhanger: '验丹簿刚翻到关键一页，门外脚步声停住。',
}

/** @returns The version-20 body brief whose chapter-outline material is the dramatic feed. */
function dramaticBodyBrief(promptVersion: 20): string {
  return buildBodyProsePrompt({
    chapterNumber: 1, sceneIds: ['chapter-1-scene-1', 'chapter-1-scene-2', 'chapter-1-scene-3'],
    obligations: [{ id: 'signal-1', description: '林澜核对第一处航标。' }],
    minChapterWords: 3000, maxChapterWords: 5000, aimWords: 4000,
    inputs: [
      { kind: 'book-outline', text: '第1章 试丹\n林澜要过验丹这一关。\n林澜核对第一处航标。' },
      { kind: 'chapter-outline', text: bodyFeed('chapter-outline', JSON.stringify(dramaticOutline), 1) },
    ],
    promptVersion,
  })
}

describe('version-20 body brief and prose view', () => {
  it('serves a readable Chinese dramatic skeleton without repeating the obligations', () => {
    const feed = bodyFeed('chapter-outline', JSON.stringify(dramaticOutline), 1)
    expect(feed).toContain('### 场景 chapter-1-scene-1')
    expect(feed).toContain('目标：在柜台前拿到验丹记录。')
    expect(feed).toContain('施压与赌注：港务长扣住验丹记录')
    expect(feed).toContain('受阻升级：第一次递灯谱被驳回')
    expect(feed).toContain('极性反转：被堵在门外 → 借潮声换来登船机会。')
    expect(feed).toContain('动作要点：林澜递上灯谱')
    expect(feed).toContain('## 章末断章卡点\n验丹簿刚翻到关键一页，门外脚步声停住。')
    // The body brief's `本章必做事件` block owns the obligation list, so the feed does not paste it again.
    expect(feed).not.toContain('林澜核对第一处航标。')
    // A version-19 outline keeps the historical feed exactly.
    const legacy = { ...dramaticOutline, cliffhanger: undefined, scenes: dramaticOutline.scenes.map(({ pressure: _p, turn: _t, valueShift: _v, ...scene }) => scene) }
    expect(bodyFeed('chapter-outline', JSON.stringify(legacy), 1)).toBe('试丹\n林澜要拿到验丹记录，却先被堵在门外。\n林澜核对第一处航标。\n在柜台前拿到验丹记录。\n林澜递上灯谱，被王掌柜驳回，只好借潮声换一次登船核对。')
  })

  it('injects the anti-RLHF dramatic rule, the per-scene reference length and the skeleton only on version 20', () => {
    const prompt = dramaticBodyBrief(20)
    expect(prompt).toContain(BODY_CRAFT_V19[0]!)
    expect(prompt).toContain(BODY_DRAMA_V20[0]!)
    expect(prompt).toContain('严禁一路顺风和一回合速通')
    expect(prompt).toContain('最后 200 字严禁松口气、体面散场、和解退场或盘算次日日程')
    expect(prompt).toContain('全章共 3 场，每场参考约 1100–1500 字')
    expect(prompt).toContain('冲突重头戏可略重、过渡略收')
    for (const term of ['施压', '受阻升级', '极性反转', '章末断章']) expect(prompt, term).toContain(term)
    // The obligation is listed once, in the dedicated block, never twice as book-outline feed and required-event block.
    expect(prompt.split('本章必做事件：')).toHaveLength(2)
    expect(prompt.split('林澜核对第一处航标。')).toHaveLength(2)
    // Version 19 gets none of it and keeps the version-19 bytes.
    const legacy = bodyBrief(19)
    expect(legacy).not.toContain('张力与反和平收口铁律')
    expect(legacy).not.toContain('每场参考约')
    expect(legacy).not.toContain('施压与赌注')
    expect(legacy).toBe(bodyBrief(19))
  })
})

describe('version-20 body-repair paragraph anchors', () => {
  const proseBody = {
    version: 1, inputRefs: [source], chapterNumber: 1,
    scenes: [{ sceneId: 'scene-1', text: '他去拿条子时，王掌柜从柜台底下抽出一本旧账。\n\n第二段开头文字也够长一些用于预览测试。' }],
  }
  const request = {
    novelId: 'novel_00000000-0000-4000-8000-000000000000', prior: proseBody,
    inputs: [{ artifactId: source.artifactId, kind: 'body', chars: 60 }],
    task: { kind: 'body', chapterNumber: 1, validationError: 'x' }, inputRefs: [source],
  }
  type Fields = { bodyFields: { path: string; kind: string; paragraphs?: string[]; paragraphAnchors?: { id: string; preview: string }[] }[] }

  it('lists the id and a whitespace-free 18-character preview for every paragraph', () => {
    const prompt = buildBodyRepairPrompt(request, 20)
    const task = JSON.parse(JSON.parse(prompt.split('\n\nTASK_DATA\n\n')[1]!).task) as Fields
    const field = task.bodyFields.find(item => item.path === 'scenes[0].text')
    if (field === undefined) throw new Error('Body repair prompt has no scene field')
    expect(field.paragraphs).toEqual(['p1', 'p2'])
    expect(field.paragraphAnchors).toEqual([
      { id: 'p1', preview: '他去拿条子时，王掌柜从柜台底下抽出一…' },
      { id: 'p2', preview: '第二段开头文字也够长一些用于预览测试…' },
    ])
    expect(prompt).toContain(V19_PROSE_RULE)
    expect(prompt).toContain(V20_PROSE_RULE)
    expect(prompt).toContain('paragraphAnchors')
    expect(prompt).toContain('严禁靠肉眼数行猜编号导致覆盖错段或产生重复段落')
    expect(prompt).toContain('局部返修严禁削弱场内的拉锯冲突，也不得把章末断章改成和平收尾')
  })

  it('keeps the version-19 patch prompt and bodyFields without anchors', () => {
    const prompt = buildBodyRepairPrompt(request, 19)
    const task = JSON.parse(JSON.parse(prompt.split('\n\nTASK_DATA\n\n')[1]!).task) as Fields
    expect(task.bodyFields.find(item => item.path === 'scenes[0].text')?.paragraphAnchors).toBeUndefined()
    expect(prompt).not.toContain('paragraphAnchors')
    expect(prompt).not.toContain(V20_PROSE_RULE)
    expect(prompt).toContain(V19_PROSE_RULE)
  })
})

describe('version-20 readable chapter outline', () => {
  const novelId = parseNovelId('novel_00c38d7c-50d8-4a1b-93f0-188daf5a9859')
  const artifactId = parseArtifactId('artifact_00c38d7c-50d8-4a1b-93f0-188daf5a9859')
  const artifact = (text: string): Artifact => ({ id: artifactId, novelId, kind: 'chapter-outline', revision: 1, text, chars: [...text].length, bytes: Buffer.byteLength(text) })
  const legacy = {
    version: 1, inputRefs: [{ artifactId }], chapterNumber: 1, title: 'Fog', throughLine: 'Find the manifest.',
    constraints: ['The light remains off.'], obligations: [{ id: 'manifest', description: 'Recover the manifest.' }],
    scenes: [{ id: 'search', purpose: 'Locate the hidden log.', action: 'Search the tower.', obligationIds: ['manifest'] }],
  }

  it('renders Pressure, Turn, Value shift and Cliffhanger when the outline carries them', () => {
    const text = JSON.stringify({ ...legacy, cliffhanger: 'A hand closes on the log.',
      scenes: [{ ...legacy.scenes[0]!, pressure: 'The tide closes the stairwell.', turn: 'The first door is locked.', valueShift: 'Blocked outside → admitted under a harder condition.' }] })
    const markdown = artifactMarkdown(artifact(text))
    expect(markdown).toContain('Purpose\n\nLocate the hidden log.')
    expect(markdown).toContain('Pressure\n\nThe tide closes the stairwell.')
    expect(markdown).toContain('Turn\n\nThe first door is locked.')
    expect(markdown).toContain('Value shift\n\nBlocked outside → admitted under a harder condition.')
    expect(markdown).toContain('## Cliffhanger\n\nA hand closes on the log.')
  })

  it('renders a version-19 outline exactly as before, with no added section', () => {
    const markdown = artifactMarkdown(artifact(JSON.stringify(legacy)))
    expect(markdown).toContain('## Scene\n\nScene ID\n\nsearch\n\nPurpose\n\nLocate the hidden log.\n\nAction\n\nSearch the tower.\n\nRequired event IDs\n\nmanifest')
    for (const heading of ['Pressure', 'Turn', 'Value shift', 'Cliffhanger']) expect(markdown).not.toContain(heading)
    expect(markdown).not.toContain('undefined')
    // The complete version-19 projection is unchanged, not merely missing the new headings.
    expect(markdown).toBe([
      '# Chapter 1 outline', 'Title', 'Fog', '## Through-line', 'Find the manifest.', '## Constraint', 'The light remains off.',
      '## Scene', 'Scene ID', 'search', 'Purpose', 'Locate the hidden log.', 'Action', 'Search the tower.', 'Required event IDs', 'manifest',
      '## Required event', 'ID', 'manifest', 'Description', 'Recover the manifest.', '## Provenance',
      '- Artifact: artifact_00c38d7c\n- Kind: chapter-outline\n- Revision: 1\n- Novel: novel_00c38d7c\n- Input artifact: artifact_00c38d7c',
    ].join('\n\n') + '\n')
  })
})
