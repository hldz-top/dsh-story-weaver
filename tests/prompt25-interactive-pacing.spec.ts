/**
 * Version 25 adds pacing presets, deeper character function, story genes and three golden openings.
 * Versions 1–24 keep their prompt bytes and the published book-outline schema even when the new request fields are set.
 */
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import { SessionId } from '@deepseek-ai/dsh-session'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import Storage from '@deepseek-ai/dsh-storage'
import * as JsonStorage from '@deepseek-ai/dsh-storage-json'
import * as DomainStorage from '@deepseek-ai/dsh-storage-domain'
import { randomUUID } from 'node:crypto'
import { expect, it, onTestFinished } from 'vitest'
import { assembleNovelArchive } from '../src/archive-model.ts'
import { artifactMarkdown } from '../src/artifact-markdown.ts'
import { parseArtifactId, parseNovelId, type Artifact } from '../src/contracts.ts'
import * as Story from '../src/index.ts'
import { STORY_WORKFLOW_GUIDANCE, storyWorkflowGuidance } from '../src/workflow-guidance.ts'
import { nativeStageOutputSchema } from '../src/native-stage-schema.ts'
import { buildStagePrompt, type PromptVersion, type StagePromptKind } from '../src/stage-prompts.ts'
import { StageOutputSchemas } from '../src/stage-output.ts'
import { mountPluginRuntime } from './support/plugin-runtime.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

const novelId = parseNovelId('novel_00c38d7c-50d8-4a1b-93f0-188daf5a9859')
const artifactId = parseArtifactId('artifact_00c38d7c-50d8-4a1b-93f0-188daf5a9859')
const source = { artifactId: 'artifact_00000000-0000-4000-8000-000000000001' as never }
const base = {
  novelId: 'novel_00000000-0000-4000-8000-000000000000' as never,
  inputs: [{ artifactId: source.artifactId, sha256: '0'.repeat(64), kind: 'settings' as const, chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}

function sha(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/** Prompts captured before version 25, with the same base this file uses. Extra request fields must not move them. */
const FROZEN = {
  22: {
    'book-outline': '0c5e04c359b25dc0baae6ba21dd60762459e7ac56377ba8809696cd353494b10',
    'review-book': 'defb0c235ef4dd9c40372708d30cc19db7d656fcfff818cd6387f07d9dc81b81',
    'chapter-outline': '5d4a2a0d2a3efde0f1bc40d532508683a6aeaefc5ab06f1a3f7584a7c1c8d415',
    body: 'c390c1cd6dd5eca27b483781f8da42d50336ba0ea2cf79ba20b172028bb1bb68',
    settings: '54a895e77a1d5558448999f5db376f653f8c6a4fbbbc50d3f8056cf57e6c4c38',
    schema: '71211436512f4cf8baaffb37e3032ae46d7e55df5b74f3fea251dcea53ffa0cf',
  },
  23: {
    'book-outline': '847170f5b325f333100c2ef07709ea1e8a0e5a25639f6fa68651c5c1e9a526c6',
    'review-book': 'defb0c235ef4dd9c40372708d30cc19db7d656fcfff818cd6387f07d9dc81b81',
    'chapter-outline': '0fa80f11ac4285d06f4f8827ea321aeb9902c908d4980afba5022491ce5ff6a9',
    body: 'c390c1cd6dd5eca27b483781f8da42d50336ba0ea2cf79ba20b172028bb1bb68',
    settings: '54a895e77a1d5558448999f5db376f653f8c6a4fbbbc50d3f8056cf57e6c4c38',
    schema: '71211436512f4cf8baaffb37e3032ae46d7e55df5b74f3fea251dcea53ffa0cf',
  },
  24: {
    'book-outline': '58f9ff709c863281519c288942e5d02794406d9f5b13629291ece6fca19fbd65',
    'review-book': 'e11d190066c6f8079fa117c054614d2dd1da828ed71de63bc0a77e515076d81a',
    'chapter-outline': '0fa80f11ac4285d06f4f8827ea321aeb9902c908d4980afba5022491ce5ff6a9',
    body: 'c390c1cd6dd5eca27b483781f8da42d50336ba0ea2cf79ba20b172028bb1bb68',
    settings: '54a895e77a1d5558448999f5db376f653f8c6a4fbbbc50d3f8056cf57e6c4c38',
    schema: 'bd0d195c1c4dd279f33237647c628c878431f141c1c578a489d48f422b22afd8',
  },
} as const

const admittedBook = {
  version: 1 as const,
  inputRefs: [source],
  contentMarkdown: 'A harbor mystery.',
  ending: 'The missing ship returns.',
  characterArcs: [{ character: 'Keeper', development: 'Learns to trust.' }],
  chapters: [{ chapterNumber: 1, title: 'Fog', purpose: 'Find the manifest.', obligations: [{ id: 'manifest', description: 'Recover the hidden manifest.' }] }],
}

const pitchV24 = {
  titleOptions: ['瘸腿进炉，废丹翻倍'],
  oneLineHook: '开局被扔进废丹炉，炉子认主后废丹能变两颗。',
  cheatExamples: ['一颗丹药掰开放进去变两颗'],
  coreRelationLock: '师姐知道炉子认主，命债只有主角能还。',
  mustSeeScenes: ['当众把废丹掰开变两颗'],
}

const storyGenes = {
  emotionTags: ['逆袭打脸', '反差喜剧'],
  keywordPool: ['废丹炉', '瘸腿', '认主'],
  ultimateHook: '炉子认的不是他，是他还没记起的那条命。',
}

const openingOptions = [
  { style: '强冲突版', preview: '丹炉盖砸下来的时候，林澜的瘸腿还卡在炉沿上，师姐已经把废丹塞进了他手里。' },
  { style: '强反差版', preview: '全宗门都说这炉子只吞废物。林澜把瘸腿伸进去，炉火反而给他让出一条路。' },
  { style: '强情绪版', preview: '师姐没看他，只把那颗人人嫌弃的废丹按进他掌心：“要么它碎，要么你碎。”' },
]

function promptOf(version: PromptVersion, kind: StagePromptKind, reviewedKind?: StagePromptKind): string {
  return buildStagePrompt({
    ...base, kind, promptVersion: version, pacingPreset: 'fast-payoff', chapterCount: 50,
    ...(reviewedKind === undefined ? {} : { reviewedKind }),
  })
}

function outlineArtifact(text: string): Artifact {
  return { id: artifactId, novelId, kind: 'book-outline', revision: 1, text, chars: [...text].length, bytes: Buffer.byteLength(text) }
}

it('keeps versions 22–24 byte-identical even when a pacing preset and a long chapter count are supplied', () => {
  for (const version of [22, 23, 24] as const) {
    const frozen = FROZEN[version]
    expect(sha(promptOf(version, 'book-outline')), `book v${version}`).toBe(frozen['book-outline'])
    expect(sha(promptOf(version, 'review', 'book-outline')), `review v${version}`).toBe(frozen['review-book'])
    expect(sha(promptOf(version, 'chapter-outline')), `chapter v${version}`).toBe(frozen['chapter-outline'])
    expect(sha(promptOf(version, 'body')), `body v${version}`).toBe(frozen.body)
    expect(sha(promptOf(version, 'settings')), `settings v${version}`).toBe(frozen.settings)
    expect(sha(JSON.stringify(nativeStageOutputSchema('book-outline', version))), `schema v${version}`).toBe(frozen.schema)
    expect(JSON.stringify(nativeStageOutputSchema('book-outline', version)), `schema text v${version}`).not.toContain('storyGenes')
    expect(JSON.stringify(nativeStageOutputSchema('book-outline', version)), `opening v${version}`).not.toContain('openingOptions')
  }
})

it('injects each pacing preset into outline, chapter, body and review, and adds volume notes only for long books', () => {
  const fast = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25, pacingPreset: 'fast-payoff' })
  expect(fast).toContain('fast-payoff')
  expect(fast).toContain('欺-打-悬')
  expect(fast).toContain('第 1 章必须内含首次小打脸或小反转闭环')
  expect(fast).toContain('每 3 章叠一次递增的里程碑爆点')
  const fastChapter = buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 25, pacingPreset: 'fast-payoff' })
  expect(fastChapter).toContain('开篇 50 字见人、见事、见冲突')
  expect(fastChapter).toContain('严禁小结式收尾')
  const fastBody = buildStagePrompt({ ...base, kind: 'body', promptVersion: 25, pacingPreset: 'fast-payoff' })
  expect(fastBody).toContain('高能金句')
  expect(fastBody).toContain('短剧可视化感')
  for (const reviewedKind of ['book-outline', 'chapter-outline', 'body'] as const) {
    const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind, promptVersion: 25, pacingPreset: 'fast-payoff' })
    expect(review, reviewedKind).toContain('没有爽点的水章')
    expect(review, reviewedKind).toContain('severity 必须为 advisory')
    expect(review, reviewedKind).toContain('永远不得判 blocking')
  }

  const concept = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25, pacingPreset: 'concept-serial' })
  expect(concept).toContain('concept-serial')
  expect(concept).toContain('代价边界')
  expect(concept).toContain('严禁降智')
  expect(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 25, pacingPreset: 'concept-serial' })).toContain('具象的设定')
  expect(buildStagePrompt({ ...base, kind: 'body', promptVersion: 25, pacingPreset: 'concept-serial' })).toContain('逻辑自洽')
  const conceptReview = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: 25, pacingPreset: 'concept-serial' })
  expect(conceptReview).toContain('系统或金手指规则模糊')
  expect(conceptReview).toContain('永远不得判 blocking')
  expect(conceptReview).not.toContain('欺-打-悬')

  const suspense = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25, pacingPreset: 'suspense-drama' })
  expect(suspense).toContain('suspense-drama')
  expect(suspense).toContain('信息差递进')
  expect(suspense).toContain('每 5 章完成一次核心线索收束')
  expect(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 25, pacingPreset: 'suspense-drama' })).toContain('认知颠覆或局势翻转')
  expect(buildStagePrompt({ ...base, kind: 'body', promptVersion: 25, pacingPreset: 'suspense-drama' })).toContain('不把配角写成递线索的工具')
  const suspenseReview = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'body', promptVersion: 25, pacingPreset: 'suspense-drama' })
  expect(suspenseReview).toContain('信息差提前泄气')
  expect(suspenseReview).toContain('severity 必须为 advisory')
  expect(suspenseReview).toContain('永远不得判 blocking')

  const customBook = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25, pacingPreset: 'custom', chapterCount: 12 })
  const omitted = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25, chapterCount: 12 })
  expect(customBook).toBe(omitted)
  expect(customBook).not.toContain('欺-打-悬')
  expect(customBook).not.toContain('代价边界并保持逻辑自洽')
  expect(customBook).not.toContain('信息差递进')
  expect(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 25, pacingPreset: 'custom' })).not.toContain('没有爽点的水章')

  const longBook = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25, chapterCount: 50 })
  expect(longBook).toContain('按每 30–50 章找自然分卷点')
  expect(longBook).toContain('伏笔回收窗口')
  expect(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25, chapterCount: 29 })).not.toContain('自然分卷点')
  expect(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25 })).not.toContain('自然分卷点')
  expect(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 25, chapterCount: 50 })).not.toContain('自然分卷点')
})

it('deepens people dimensions without touching the version-15 double table or a non-people dimension', () => {
  for (const code of ['e1', 'e3', 'e4', 'e5', 'e6'] as const) {
    const prompt = buildStagePrompt({
      ...base, kind: 'settings', promptVersion: 25, task: JSON.stringify({ dimensionCode: code }),
      ...(code === 'e5' || code === 'e6' ? { characterDimensions: [code], maxCharacters: 12 } : {}),
    })
    expect(prompt, code).toContain('一句话传播标签')
    expect(prompt, code).toContain('叙事功能定位')
    expect(prompt, code).toContain('动机必须合理')
    expect(prompt, code).toContain('关系怎么变')
    expect(prompt, code).toContain('不写无脑降智靶子')
  }
  const ally = buildStagePrompt({
    ...base, kind: 'settings', promptVersion: 25, task: JSON.stringify({ codes: ['e5', 'b1'] }),
    characterDimensions: ['e5'], maxCharacters: 12,
  })
  expect(ally).toContain('内核表仍是「角色、身份、欲望、恐惧、缺陷、误读框架、反差、出场章」')
  expect(ally).toContain('声纹表仍是「角色、句式、专属词、称呼主角、自称、身体签、禁语」')
  expect(ally).toContain('The core table has exactly these 8 columns')
  expect(ally).toContain('The voice table has exactly these 7 columns')
  const world = buildStagePrompt({ ...base, kind: 'settings', promptVersion: 25, task: JSON.stringify({ dimensionCode: 'b1' }) })
  expect(world).not.toContain('一句话传播标签')
  expect(world).not.toContain('叙事功能定位')
  expect(buildStagePrompt({ ...base, kind: 'settings', promptVersion: 24, task: JSON.stringify({ dimensionCode: 'e1' }) })).not.toContain('一句话传播标签')
})

it('carries story genes and three openings through schema, admission, markdown, archive and a pitch-free outline stays unchanged', () => {
  const published = JSON.stringify(nativeStageOutputSchema('book-outline', 25))
  expect(published).toContain('"storyGenes"')
  expect(published).toContain('"openingOptions"')
  expect(published).toContain('Two to four core emotion tags')
  expect(published).toContain('50–120 characters of the opening picture')
  expect(nativeStageOutputSchema('book-outline', 25).required ?? []).not.toContain('pitch')
  const v24 = JSON.stringify(nativeStageOutputSchema('book-outline', 24))
  expect(v24).not.toContain('storyGenes')
  expect(v24).toContain('Reader-facing market hook pitch card for prompt version 24+')

  const bookPrompt = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 25 })
  expect(bookPrompt).toContain('storyGenes')
  expect(bookPrompt).toContain('openingOptions')
  expect(bookPrompt).toContain('强冲突版')
  expect(bookPrompt).toContain('强反差版')
  expect(bookPrompt).toContain('强情绪版')
  expect(bookPrompt).toContain('严禁天气描写、睡醒开场、照镜子描外貌、简历式自我介绍、世界观百科科普')
  const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: 25 })
  expect(review).toContain('pitch.openingOptions')
  expect(review).toContain('pitch.storyGenes')
  expect(review).toContain('severity 必须为 advisory')
  expect(review).toContain('永远不得判 blocking')

  const withGenes = { ...admittedBook, pitch: { ...pitchV24, storyGenes, openingOptions } }
  expect(StageOutputSchemas['book-outline'].parse(admittedBook)).toEqual(admittedBook)
  expect(StageOutputSchemas['book-outline'].parse({ ...admittedBook, pitch: pitchV24 })).toEqual({ ...admittedBook, pitch: pitchV24 })
  expect(StageOutputSchemas['book-outline'].parse(withGenes)).toEqual(withGenes)
  expect(StageOutputSchemas['book-outline'].safeParse({ ...admittedBook, pitch: { ...pitchV24, extra: 'no' } }).success).toBe(false)
  expect(StageOutputSchemas['book-outline'].safeParse({ ...admittedBook, pitch: { openingOptions: [] } }).success).toBe(false)

  const plain = artifactMarkdown(outlineArtifact(JSON.stringify(admittedBook)))
  const hooked = artifactMarkdown(outlineArtifact(JSON.stringify({ ...admittedBook, pitch: pitchV24 })))
  const extended = artifactMarkdown(outlineArtifact(JSON.stringify(withGenes)))
  expect(plain).not.toContain('Story genes')
  expect(plain).not.toContain('Opening options')
  expect(hooked).not.toContain('Story genes')
  expect(hooked).not.toContain('Opening options')
  expect(hooked).toContain('Candidate titles')
  expect(extended).toContain('Story genes')
  expect(extended).toContain('Opening options')
  expect(extended).toContain('逆袭打脸')
  expect(extended).toContain('强冲突版')
  expect(extended.indexOf('Story genes')).toBeGreaterThan(extended.indexOf('Must-see scenes'))

  const archived = assembleNovelArchive({
    novelId: 'novel_00c38d7c-50d8-4a1b-93f0-188daf5a9859', title: '雾港',
    bookOutline: { revision: 1, contentMarkdown: '林澜追查雾港。', ending: '船队返航。', pitch: { ...pitchV24, storyGenes, openingOptions } },
  })
  expect(archived.bookOutline?.pitch).toEqual({ ...pitchV24, storyGenes, openingOptions })
  const historical = assembleNovelArchive({
    novelId: 'novel_00c38d7c-50d8-4a1b-93f0-188daf5a9859', title: '雾港',
    bookOutline: { revision: 1, contentMarkdown: '林澜追查雾港。', ending: '船队返航。', pitch: pitchV24 },
  })
  expect(historical.bookOutline?.pitch).toEqual(pitchV24)
  expect(historical.bookOutline?.pitch).not.toHaveProperty('storyGenes')
  expect(historical.bookOutline?.pitch).not.toHaveProperty('openingOptions')
})

it('shows story genes and the three openings on the book-outline approval card', { timeout: 240_000 }, async () => {
  const overview = '守灯人林澜发现雾港的航标被人连夜调换。'
  const beats = '第1章 林澜沿着假灯光走进暗礁区。'
  const storyMarkdown = `## 故事简介\n\n${overview}\n\n## 分章剧情梗概\n\n${beats}`
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' }, intervene(stage, output) {
    if (stage.kind !== 'book-outline' || !('chapters' in output)) return output
    const book = StageOutputSchemas['book-outline'].parse(output)
    return { ...book, contentMarkdown: storyMarkdown, pitch: { ...pitchV24, storyGenes, openingOptions } }
  } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('awaiting_approval')
  const summary = outcome.value.awaitingApproval?.summary ?? ''
  expect(summary).toContain('作品基因')
  expect(summary).toContain('逆袭打脸')
  expect(summary).toContain('黄金开篇候选（三选一）')
  expect(summary).toContain('强冲突版')
  expect(summary).toContain('强反差版')
  expect(summary).toContain('强情绪版')
  expect(summary).toContain('候选书名')
  expect(outcome.value.awaitingApproval?.nextStepHint).toContain('卖点与钩子')
  expect(outcome.value.awaitingApproval?.nextStepHint).toContain('黄金开篇三选一')
  expect(outcome.value.awaitingApproval?.nextStepHint).toContain('ask_user_question')
  const model = fixture.service.getManuscript(fixture.actor, fixture.novel.id)
  expect(model.heads.some(head => head.target.kind === 'book-outline')).toBe(true)
})

it('keeps a paused outline without the new pitch fields on the historical hook card', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' }, intervene(stage: WritingFixtureStage, output: object) {
    if (stage.kind !== 'book-outline' || !('chapters' in output)) return output
    const book = StageOutputSchemas['book-outline'].parse(output)
    return { ...book, contentMarkdown: '## 故事简介\n\n林澜追查雾港。\n\n## 分章剧情梗概\n\n第1章 她走进暗礁。', pitch: pitchV24 }
  } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  const summary = outcome.value.awaitingApproval?.summary ?? ''
  expect(summary).toContain('候选书名')
  expect(summary).not.toContain('作品基因')
  expect(summary).not.toContain('黄金开篇候选（三选一）')
})

it('omits workflow guidance when the system-prompt service is not mounted', () => {
  const ctx = { get: (name: string) => name === 'systemPrompt' ? undefined : {} }
  expect(storyWorkflowGuidance(ctx as never)).toEqual({})
  expect(storyWorkflowGuidance({ get: () => ({ assemble() { return undefined } }) } as never)).toEqual({ guidance: STORY_WORKFLOW_GUIDANCE })
})

it('mounts the brainstorm workflow section and removes it when the tools are hidden or the plugin unloads', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-story-workflow-'))
  const cwd = join(root, 'author')
  await mkdir(cwd)
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  await mountAgentLoopTestDependencies(ctx)
  await mountPluginRuntime(ctx, root)
  await ctx.plugin(Storage)
  await ctx.plugin(JsonStorage, { root: join(root, 'storage') })
  await ctx.plugin(DomainStorage, { backend: 'json' })
  await ctx.plugin(LocalFileSystem, { cwd: root })
  const plugin = await ctx.plugin(Story, new Story.Config())
  const harness = await mountAgentLoopTestHarness(ctx)
  const mounted = await ctx.systemPrompt.assemble()
  const section = mounted.sections.find(item => item.name === 'story:workflow')
  expect(section?.text).toContain('头脑风暴')
  expect(section?.text).toContain('第 1 轮')
  expect(section?.text).toContain('第 2 轮')
  expect(section?.text).toContain('fast-payoff')
  expect(section?.text).toContain('concept-serial')
  expect(section?.text).toContain('suspense-drama')
  expect(section?.text).toContain('custom')
  expect(section?.text).toContain('跳过头脑风暴')
  expect(section?.text).toContain('awaiting_approval')
  expect(section?.text).toContain('ask_user_question')
  expect(renderPrompt(mounted)).toContain('头脑风暴')
  expect(ctx.tools.get('story_create_novel')?.guidance).toBe(STORY_WORKFLOW_GUIDANCE)
  expect(ctx.tools.get('story_write')?.guidance).toBe(STORY_WORKFLOW_GUIDANCE)

  const agent = await harness.create(SessionId(randomUUID()), { provider: 'fixture', model: 'deterministic' }, { cwd })
  agent.ctx.tools.restrict({ deny: ['story_create_novel', 'story_write'] })
  const scope = scopeOf(agent.ctx)
  if (scope === undefined) throw new Error('agent scope is missing')
  const hidden = await ctx.systemPrompt.assemble({ scope })
  const hiddenSection = hidden.sections.find(item => item.name === 'story:workflow')
  expect(hiddenSection?.text.trim() ?? '').toBe('')
  expect(renderPrompt(hidden)).not.toContain('头脑风暴')
  expect(renderPrompt(hidden)).not.toContain('fast-payoff')

  await plugin.dispose()
  const unloaded = await ctx.systemPrompt.assemble()
  expect(unloaded.sections.some(item => item.name === 'story:workflow')).toBe(false)
  expect(renderPrompt(unloaded)).not.toContain('头脑风暴')
})
