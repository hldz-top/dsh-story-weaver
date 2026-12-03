/**
 * Version 19 rebuilds the body chassis rather than adding another prompt patch.
 *
 * These cases pin the version-18 bytes, prove the settings hard-fact card drops the gazetteer prose while keeping names,
 * ranks, prices and the e5/e6 tables, prove the plain-prose prompt and its scene-marked parser, prove the chapter-outline
 * script gate, and run one chapter end to end through the Markdown body channel with a patch repair that keeps the
 * paragraph and quotation contract. Version 18 keeps its JSON channel and its exact bytes.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { BODY_CRAFT_V19, BODY_PROSE_SYSTEM, buildBodyProsePrompt, normalizeBodyProseText, parseBodyProseOutput } from '../src/body-prose.ts'
import { BODY_PATCH_REQUIREMENT } from '../src/body-repair.ts'
import { parseArtifactId } from '../src/contracts.ts'
import { OUTLINE_PATCH_REQUIREMENT, V19_CHAPTER_OUTLINE_PATCH_RULE } from '../src/outline-repair.ts'
import { settingsFactCard } from '../src/prose-view.ts'
import { buildStagePrompt } from '../src/stage-prompts.ts'
import { StageExecutionError } from '../src/stage-executor.ts'
import { StageOutputSchemas } from '../src/stage-output.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')
const base = {
  novelId: 'novel_00000000-0000-4000-8000-000000000000' as never,
  inputs: [{ artifactId: 'artifact_00000000-0000-4000-8000-000000000001' as never, sha256: '0'.repeat(64), kind: 'settings', chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}
const v18 = { ...base, promptVersion: 18 as const }

/** SHA-256 of the four version-19 predecessors on version 18. Version 19 changes none of them. */
const frozenV18 = {
  'book-outline': 'ebe2e918ee46f5a5f87826cb50cde16c67e4e5707e1839af5ee3ba6997daa729',
  'chapter-outline': '2582b0641d7d6d729e7efc68ce26a11656b39e94365bb25fdabb4dc64b1358f8',
  body: 'c390c1cd6dd5eca27b483781f8da42d50336ba0ea2cf79ba20b172028bb1bb68',
  review: '0028f55a53ac2cb4456111deae3a9bf66ba9ae2cae30438990df25a37f0db362',
} as const

it('keeps every version-18 outline, body and body-review prompt byte-identical to its historical text', () => {
  expect(sha256(buildStagePrompt({ ...v18, kind: 'book-outline' }))).toBe(frozenV18['book-outline'])
  expect(sha256(buildStagePrompt({ ...v18, kind: 'chapter-outline' }))).toBe(frozenV18['chapter-outline'])
  expect(sha256(buildStagePrompt({ ...v18, kind: 'body' }))).toBe(frozenV18.body)
  expect(sha256(buildStagePrompt({ ...v18, kind: 'review', reviewedKind: 'body' }))).toBe(frozenV18.review)
  // The version-18 contract still carries its own sentences and every version-19 sentence stays out of it.
  const chapter = buildStagePrompt({ ...v18, kind: 'chapter-outline' })
  expect(chapter).toContain('每章只规划 2–4 个大场（scenes，宿主硬上限 4 场')
  expect(chapter).toContain('约 900–1500 字')
  expect(chapter).not.toContain('80–160 字')
  expect(chapter).not.toContain('240 字')
  expect(chapter).not.toContain('constraints 最多 5 条硬红线')
  // A version-18 chapter-outline review never receives the version-19 "a plan is not prose" rule.
  const chapterReview = buildStagePrompt({ ...v18, kind: 'review', reviewedKind: 'chapter-outline' })
  expect(chapterReview).not.toContain('本稿是章节大纲（chapter-outline），不是正文（body）')
  expect(chapterReview).not.toContain('throughLine 本就是全章摘要')
  expect(chapterReview).toContain('vague but present plan')
  const body = buildStagePrompt({ ...v18, kind: 'body' })
  expect(body).toContain('世界与配角写“重”、写“真”')
  expect(body).toContain('Produce the final value with the native structured_output tool')
  expect(body).not.toContain('活人魂与情绪温度')
})

it('asks a version-19 chapter outline for 80–160 characters and landed premises, and tells its review that a plan is not prose', () => {
  const v19 = { ...base, promptVersion: 19 as const }
  const chapter = buildStagePrompt({ ...v19, kind: 'chapter-outline' })
  expect(chapter).toContain('每场 action 严控 80–160 字')
  expect(chapter).toContain('80–160')
  expect(chapter).toContain('240')
  expect(chapter).toContain('宿主硬上限 240 字，超过直接拒收返修')
  expect(chapter).toContain('创作简报指定的开局设定（如穿越/前世来历）与每章硬性配额必须用精炼事实句逐条落进场景 action')
  expect(chapter).toContain('宁可省环境细节，也不可漏掉硬前提')
  expect(chapter).toContain('constraints 最多 5 条硬红线')
  const review = buildStagePrompt({ ...v19, kind: 'review', reviewedKind: 'chapter-outline' })
  expect(review).toContain('本稿是章节大纲（chapter-outline），不是正文（body）')
  expect(review).toContain('throughLine 本就是全章摘要')
  expect(review).toContain('严禁把它当成「正文开篇剧透」或「章纲口吻」来批评')
  expect(review).toContain('严禁在 blocking 或 advisory 中要求往章纲里补台词原话、感官细节或扩写场景')
  expect(review).toContain('逻辑自洽，即算合格')
  // A version-19 review of any other candidate keeps the rule out.
  expect(buildStagePrompt({ ...v19, kind: 'review', reviewedKind: 'body' })).not.toContain('本稿是章节大纲（chapter-outline），不是正文（body）')
  expect(buildStagePrompt({ ...v19, kind: 'review', reviewedKind: 'book-outline' })).not.toContain('本稿是章节大纲（chapter-outline），不是正文（body）')
})

/** A deliberately prose-heavy settings collection: about 12k characters of gazetteer narration around hard facts. */
function proseSettings(): { readonly json: string; readonly totalChars: number } {
  const inputRefs = [{ artifactId: 'artifact_00000000-0000-4000-8000-000000000001' }]
  const longParagraph = '雾港的地方志用极冷的笔调记录了每一处礁石、每一盏旧灯与每一段无关紧要的潮汐掌故，这些段落读来漫长而缺少可以直接使用的硬事实。'
  const narrator = `# 雾港风物志\n\n${`${longParagraph}\n\n`.repeat(100)}- 灵石兑率：1 灵石 = 30 文\n炼气三层：可御轻器。\n`
  const dimensions = [
    { version: 1, inputRefs, dimensionCode: 'a1', facts: [{ id: 'fact-rank', statement: '灵石兑率：1 灵石 = 30 文' }, { id: 'fact-price', statement: '验丹费三十文一枚' }], contentMarkdown: narrator },
    { version: 1, inputRefs, dimensionCode: 'a2', facts: [{ id: 'fact-rule', statement: '港务长有验丹之权' }], contentMarkdown: `# 礼制\n\n${`${longParagraph}\n\n`.repeat(100)}- 见官须持灯\n- 验丹须登记\n` },
    { version: 1, inputRefs, dimensionCode: 'e5', facts: [{ id: 'fact-lin', statement: '林澜是守灯人' }], contentMarkdown: '# 人物\n\n| 角色 | 身份 | 欲望 |\n| --- | --- | --- |\n| 林澜 | 守灯人 | 查明航标 |\n| 韩铁衣 | 港务长 | 压下旧案 |' },
    { version: 1, inputRefs, dimensionCode: 'e6', facts: [{ id: 'fact-han', statement: '韩铁衣说话慢' }], contentMarkdown: '# 口吻\n\n| 角色 | 句式 | 自称 |\n| --- | --- | --- |\n| 林澜 | 短句 | 我 |\n| 韩铁衣 | 长句 | 本官 |' },
  ]
  const json = JSON.stringify({ version: 1, inputRefs, selectedCodes: dimensions.map(item => item.dimensionCode), dimensions })
  return { json, totalChars: [...json].length }
}

describe('settingsFactCard', () => {
  it('compresses a 12k gazetteer to a bounded hard-fact card that keeps prices, ranks and the e5/e6 tables', () => {
    const { json, totalChars } = proseSettings()
    expect(totalChars).toBeGreaterThan(12_000)
    const card = settingsFactCard(json)
    expect([...card].length).toBeLessThanOrEqual(2500)
    // At least a 75% reduction: the essay paragraphs are gone, not merely moved.
    expect((totalChars - [...card].length) / totalChars).toBeGreaterThanOrEqual(0.75)
    expect(card).toContain('灵石兑率：1 灵石 = 30 文')
    expect(card).toContain('验丹费三十文一枚')
    expect(card).toContain('炼气三层：可御轻器。')
    expect(card).toContain('| 林澜 | 守灯人 | 查明航标 |')
    expect(card).toContain('| 韩铁衣 | 港务长 | 压下旧案 |')
    expect(card).toContain('| 韩铁衣 | 长句 | 本官 |')
    expect(card).not.toContain('雾港的地方志用极冷的笔调记录了每一处礁石')
  })

  it('truncates a value that is not a settings collection, so every body stage stays bounded', () => {
    const text = 'a'.repeat(5000)
    expect(settingsFactCard(text, 100)).toHaveLength(100)
    expect(settingsFactCard('not json', 3)).toBe('not')
    // A settings dimension is not the collection; the raw bound still applies.
    const dimension = JSON.stringify({ version: 1, inputRefs: [{ artifactId: 'artifact_00000000-0000-4000-8000-000000000001' }], dimensionCode: 'a1', facts: [{ id: 'f', statement: 'x' }], contentMarkdown: 'y'.repeat(3000) })
    expect([...settingsFactCard(dimension, 200)].length).toBe(200)
  })
})

const inputRef = { artifactId: parseArtifactId('artifact_00000000-0000-4000-8000-000000000001') }

describe('normalizeBodyProseText and parseBodyProseOutput', () => {
  it('repairs a single-line-feed wall into blank-line paragraphs while two independent panels stay adjacent', () => {
    expect(normalizeBodyProseText('第一句\n第二句\n【面板一】\n【面板二】')).toBe('第一句\n\n第二句\n\n【面板一】\n【面板二】')
    // Already-paragraph text keeps its own blank lines; three or more collapse to one blank line.
    expect(normalizeBodyProseText('第一段\n\n\n第二段')).toBe('第一段\n\n第二段')
  })

  it('unifies 「」 and 『』 into “” and ‘’ without touching panels or titles', () => {
    expect(normalizeBodyProseText('他说「快走」，又补了句『别回头』。')).toBe('他说“快走”，又补了句‘别回头’。')
    expect(normalizeBodyProseText('【任务：限时 90 秒】\n《雾港志》')).toBe('【任务：限时 90 秒】\n\n《雾港志》')
  })

  it('parses scene-marked Markdown, strips one outer fence, and normalises each scene', () => {
    const raw = '```markdown\n=== SCENE chapter-1-scene-1 ===\n他说「快走」。\n灯灭了。\n【面板一】\n【面板二】\n\n=== SCENE chapter-1-scene-2 ===\n『风起了』。\n\n灯又亮了。\n```'
    const body = parseBodyProseOutput(raw, { chapterNumber: 1, inputRefs: [inputRef], sceneIds: ['chapter-1-scene-1', 'chapter-1-scene-2'] })
    expect(body).toMatchObject({ version: 1, chapterNumber: 1, inputRefs: [inputRef] })
    expect(body.scenes.map(scene => scene.sceneId)).toEqual(['chapter-1-scene-1', 'chapter-1-scene-2'])
    expect(body.scenes[0]!.text).toBe('他说“快走”。\n\n灯灭了。\n\n【面板一】\n【面板二】')
    expect(body.scenes[1]!.text).toBe('‘风起了’。\n\n灯又亮了。')
  })

  it('throws stage-malformed for a missing, reordered or empty scene so the existing capture retry runs', () => {
    const expected = { chapterNumber: 1, inputRefs: [inputRef], sceneIds: ['s1', 's2'] }
    for (const raw of [
      '=== SCENE s1 ===\n\n只有第一场。',
      '=== SCENE s2 ===\n\n第二场。\n\n=== SCENE s1 ===\n\n第一场。',
      '=== SCENE s1 ===\n\n第一场。\n\n=== SCENE s2 ===\n\n',
    ]) {
      try {
        parseBodyProseOutput(raw, expected)
        throw new Error('Expected a malformed plain-prose reply')
      } catch (cause) {
        expect(cause).toBeInstanceOf(StageExecutionError)
        expect((cause as StageExecutionError).code).toBe('stage-malformed')
      }
    }
    expect(() => parseBodyProseOutput('=== SCENE s2 ===\n\n第二场。', expected)).toThrow(/expected \["s1", "s2"\], got \["s2"\]/u)
    expect(() => parseBodyProseOutput('=== SCENE s1 ===\n\n=== SCENE s2 ===\n\n第二场。', expected)).toThrow(/wrote no prose/u)
  })
})

describe('buildBodyProsePrompt', () => {
  const prompt = buildBodyProsePrompt({
    chapterNumber: 1, sceneIds: ['chapter-1-scene-1', 'chapter-1-scene-2'], obligations: [{ id: 'signal-1', description: '林澜核对第一处航标' }],
    minChapterWords: 3000, maxChapterWords: 5000, aimWords: 4000,
    inputs: [
      { kind: 'creative-brief', text: '守灯人林澜在虚构雾港追查失踪船只。' },
      { kind: 'settings', text: '[a1]\n灵石兑率：1 灵石 = 30 文' },
      { kind: 'book-outline', text: '第1章 雾港航标\n林澜查明第一处航标。' },
      { kind: 'chapter-outline', text: '林澜走向第一处航标。' },
      { kind: 'research-evidence', text: JSON.stringify({ version: 3, outcome: 'not-needed', findings: [{ questionId: 'research-skipped', conclusion: 'Research is disabled for this run.' }], observations: [] }) },
    ],
    openingIn50: true, castCards: [{ name: '林澜', tell: '说话前先捏灯' }], misreadMap: [{ sceneId: 'chapter-1-scene-1', frame: '利益' }], uncastNames: ['王二'],
    validationError: 'Host openingIn50 check: chapter 1 must show a person, an event, and a conflict inside the first 50 Story-counted words (missing: conflict).',
    revisionInstructions: '把铜印的来历写清。', sameDefectNote: 'The same defect was not fixed in the previous round.',
  })

  it('is pure Chinese prose guidance with no JSON capture protocol and no hosted inputs', () => {
    expect(prompt).toContain('# 写作要求')
    expect(prompt).toContain('# 参考材料')
    expect(prompt).toContain('# 输出格式（必须严格遵守）')
    for (const junk of ['story_read_artifact', 'structured_output', 'HOST_INPUTS', 'OUTPUT_SCHEMA', 'TASK_DATA', '```json']) {
      expect(prompt, junk).not.toContain(junk)
    }
    expect(BODY_PROSE_SYSTEM).toContain('你是中文网文作家')
    expect(BODY_PROSE_SYSTEM).toContain('不要输出 JSON')
    expect(BODY_PROSE_SYSTEM).toContain('不要代码围栏')
  })

  it('states the 4000-word midpoint aim, the acceptance range and the returned live-person craft', () => {
    expect(prompt).toContain('目标篇幅约 4000 字')
    expect(prompt).toContain('可接受范围 3000–5000 字')
    expect(prompt).toContain('前 50 字内必须出现具体人物、具体事件与具体冲突')
    expect(prompt).toContain('活人魂与情绪温度')
    expect(prompt).toContain('生理狼狈')
    expect(prompt).toContain('怕死、肉疼、懵逼、强装镇定、心里骂娘嘴上客气')
    expect(prompt).toContain('试丹、当众问话、谈判、生死危机')
    expect(prompt).toContain('严禁十行病历卡式草草过场')
    expect(prompt).toContain('严禁降智捧哏')
    expect(prompt).toContain('段与段之间必须空一行')
    expect(prompt).toContain('对话统一使用中文双引号“”')
    expect(prompt).toContain('【笔法示范·无关题材】')
    expect(prompt).toContain('脚趾在靴子里死死抠着地面')
    expect(prompt).toContain('与本书无关，严禁照搬人物、情节或设定')
    // The demonstration stays in the shared craft brief, not duplicated ad hoc in the prompt builder.
    expect(BODY_CRAFT_V19.some(line => line.includes('【笔法示范·无关题材】'))).toBe(true)
  })

  it('puts the host failure first, lists cast and misreads, and drops empty research evidence', () => {
    const failure = prompt.indexOf('【宿主校验错误】')
    const chapter = prompt.indexOf('本章为第 1 章')
    expect(failure).toBeGreaterThan(-1)
    expect(failure).toBeLessThan(chapter)
    expect(prompt).toContain('【作者修订要求】')
    expect(prompt).toContain('【重复缺陷提示】')
    expect(prompt).toContain('林澜：说话前先捏灯')
    expect(prompt).toContain('误读框架：chapter-1-scene-1 利益')
    expect(prompt).toContain('未录入人物卡的出场名：王二')
    expect(prompt).not.toContain('research-skipped')
    expect(prompt).not.toContain('Research is disabled for this run.')
    expect(prompt).toContain('## 创作简报')
    expect(prompt).toContain('## 硬事实设定卡')
    expect(prompt).toContain('## 本章书纲要点')
    expect(prompt).toContain('## 本章场景大纲')
    expect(prompt).toContain('本章必做事件：')
    expect(prompt).toContain('林澜核对第一处航标')
    expect(prompt).toContain('=== SCENE chapter-1-scene-1 ===\n=== SCENE chapter-1-scene-2 ===')
  })
})

it('rejects a version-19 chapter outline that writes the script and accepts the repaired plan', async () => {
  const longAction = '林澜站在船头，先是想了一遍父亲当年如何教他辨认灯语，又想起港务长昨日那番含混的敲打，随后转头吩咐同伴把缆绳重新系紧，接着一步一步走到桅杆下面，抬头看了很久，才压低声音把心里的判断说了出来。'.repeat(3)
  expect([...longAction].length).toBeGreaterThan(260)
  const compressedAction = '穿越前世的身份不能提前暴露，林澜必须先拿到港务长的验丹记录，再借灯语确认第一处航标，随后把证据交给同行的老船长，并当场避开港务长的盘问，最后在退潮前赶到灯塔底层，保住这条还没被篡改的航道。'
  const sevenConstraints = ['保持信息边界。', '不写未来视角。', '物价自洽。', '礼制自洽。', '灯语规则。', '港务长有验丹之权。', '不写现代器物。']
  const fixture = await useWritingFixture({
    intervene(stage: WritingFixtureStage, output: object) {
      // The script gate keeps the admitted outline, so the next round is a patch that compresses the long action and
      // trims the constraint array instead of rewriting the whole plan.
      if (stage.data.kind === 'chapter-outline' && stage.data.requirements.includes(OUTLINE_PATCH_REQUIREMENT)) {
        return {
          version: 1,
          changes: [
            { op: 'set', path: 'scenes[0].action', value: compressedAction },
            { op: 'set-strings', path: 'constraints', value: sevenConstraints.slice(0, 5) },
          ],
        }
      }
      if (stage.kind !== 'chapter-outline' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
      const outline = StageOutputSchemas['chapter-outline'].parse(output)
      return { ...outline, constraints: sevenConstraints, scenes: [{ ...outline.scenes[0]!, action: longAction }] }
    },
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 19, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  expect(outcome.value.promptVersion).toBe(19)
  const gated = [...fixture.stages.values()].filter(stage => stage.kind === 'chapter-outline' && stage.task?.validationError != null)
  expect(gated).toHaveLength(1)
  expect(gated[0]!.task!.validationError).toContain('prompt version 19 allows at most 240 characters of action per scene')
  expect(gated[0]!.task!.validationError).toContain('at most 5 constraints per chapter')
  expect(gated[0]!.task!.validationError).toContain('Compress each scene action to 80–160 characters')
  expect(gated[0]!.task!.validationError).toContain('Preserve every required obligation, opening premise (such as transmigration or prior-life facts) and brief quota already landed in the outline')
  // The next round stays a patch on the admitted outline: it names the long action and the constraint array only.
  const patchStage = gated[0]!
  if (patchStage.data.kind !== 'chapter-outline') throw new Error('The gate repair is not a chapter-outline stage')
  expect(patchStage.data.requirements).toContain(OUTLINE_PATCH_REQUIREMENT)
  expect(patchStage.prompt).toContain(V19_CHAPTER_OUTLINE_PATCH_RULE)
  expect(patchStage.prompt).toContain('80–160 字（宿主硬上限 240 字，超过直接拒收）')
  expect(patchStage.prompt).toContain('严禁删掉创作简报指定的开局设定（如穿越/前世背景）、每章硬性配额或已落地的义务事实')
  expect(patchStage.prompt).toContain('scenes[0].action')
  expect(outcome.value.attempts.filter(attempt => attempt.key.startsWith('chapter-outline/1/candidate/') && !attempt.key.includes('/review')).length).toBe(2)
  const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'chapter-outline')
  if (head === undefined) throw new Error('Chapter outline was not applied')
  const applied = StageOutputSchemas['chapter-outline'].parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: head.artifact.id }).text))
  expect([...applied.scenes[0]!.action].length).toBeLessThanOrEqual(240)
  expect(applied.scenes[0]!.action).toBe(compressedAction)
  expect(applied.constraints.length).toBeLessThanOrEqual(5)
  expect(applied.constraints).toEqual(sevenConstraints.slice(0, 5))
}, 180_000)

it('never applies the version-19 outline script gate to a version-18 chapter outline', async () => {
  const longAction = '林澜站在船头，先是想了一遍父亲当年如何教他辨认灯语，又想起港务长昨日那番含混的敲打，随后转头吩咐同伴把缆绳重新系紧，接着一步一步走到桅杆下面，抬头看了很久，才压低声音把心里的判断说了出来。'.repeat(3)
  expect([...longAction].length).toBeGreaterThan(240)
  const fixture = await useWritingFixture({
    intervene(stage: WritingFixtureStage, output: object) {
      if (stage.kind !== 'chapter-outline' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
      const outline = StageOutputSchemas['chapter-outline'].parse(output)
      return { ...outline, constraints: ['一', '二', '三', '四', '五', '六'], scenes: [{ ...outline.scenes[0]!, action: longAction }] }
    },
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 18, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  expect(outcome.value.promptVersion).toBe(18)
  expect([...fixture.stages.values()].filter(stage => stage.kind === 'chapter-outline' && stage.task?.validationError != null)).toEqual([])
  const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'chapter-outline')
  if (head === undefined) throw new Error('Chapter outline was not applied')
  const applied = StageOutputSchemas['chapter-outline'].parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: head.artifact.id }).text))
  expect([...applied.scenes[0]!.action].length).toBeGreaterThan(240)
  expect(applied.constraints).toHaveLength(6)
}, 180_000)

it('writes one chapter through the plain Markdown body channel and keeps the paragraph and quotation contract after a patch repair', async () => {
  let bodyReviews = 0
  const fixture = await useWritingFixture({
    executionLimits: { researchEnabled: false, maxRepairAttempts: 1 },
    intervene(stage, output) {
      // The first body review blocks so the runner asks for a patch of the admitted body.
      if (stage.kind === 'review' && typeof stage.task?.measuredWordCount === 'number') {
        bodyReviews += 1
        if (bodyReviews !== 1) return output
        const paragraphId = stage.task.paragraphs?.[0]?.id
        if (paragraphId === undefined) throw new Error('Body review has no paragraph to cite')
        return { ...output, issues: [{ id: 'body-conflict', severity: 'blocking', category: 'consistency', location: '首场', message: '只改被点名的段落，使它与已采纳的设定一致。', evidence: [{ paragraphId, problem: '这一段与已采纳的设定矛盾。' }] }] }
      }
      if (stage.data.kind === 'body' && stage.data.requirements.includes(BODY_PATCH_REQUIREMENT)) {
        // A single-line-feed wall with 「」 quotes, long enough to keep the chapter inside the accepted range.
        return { version: 1, changes: [{ op: 'set', path: 'scenes[0].text', value: `他说「快走」。\n字墙一。\n字墙二。\n${'林澜继续核对航标并把结果记入日志。'.repeat(200)}` }] }
      }
      return output
    },
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 19, settingsRoots: ['a1'], chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  expect(outcome.value.promptVersion).toBe(19)
  const bodies = [...fixture.stages.values()].filter(stage => stage.kind === 'body')
  const draft = bodies[0]!
  expect(draft.prompt).toContain('# 写作要求')
  expect(draft.prompt).toContain('目标篇幅约 4000 字')
  expect(draft.prompt).not.toContain('\n\nTASK_DATA\n\n')
  expect(draft.prompt).not.toContain('HOST_INPUTS')
  const patch = bodies[1]!
  expect(patch.data.kind).toBe('body')
  expect(patch.prompt).toContain('局部返修守则')
  expect(patch.prompt).toContain('保持原章的活人语气与情绪温度')
  expect(patch.prompt).toContain('对白统一使用中文双引号“”')
  const chapter = fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters[0]
  if (chapter === undefined) throw new Error('Chapter was not applied')
  const stored = StageOutputSchemas.body.parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: chapter.body.id }).text))
  expect(stored.scenes[0]!.text).toContain('他说“快走”。')
  expect(stored.scenes[0]!.text).not.toContain('「')
  expect(stored.scenes[0]!.text).toContain('他说“快走”。\n\n字墙一。\n\n字墙二。')
}, 180_000)

it('keeps the version-18 body stage on its JSON channel', async () => {
  const fixture = await useWritingFixture()
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 18, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  expect(outcome.value.promptVersion).toBe(18)
  const body = [...fixture.stages.values()].find(stage => stage.kind === 'body' && stage.data.kind === 'body' && !stage.data.requirements.includes(BODY_PATCH_REQUIREMENT))!
  expect(body.prompt).toContain('TASK_DATA')
  expect(body.prompt).toContain('HOST_INPUTS')
  expect(body.prompt).toContain('OUTPUT_SCHEMA')
  expect(body.prompt).toContain('Write the complete assigned chapter')
  expect(body.prompt).not.toContain('# 写作要求')
}, 180_000)
