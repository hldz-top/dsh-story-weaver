/**
 * Version 24 is the chart-level 3-second hook engine for the whole-book outline.
 *
 * These cases keep versions 1–23 free of the new hook sentences and of the published `pitch` field, prove that version
 * 24 asks for the pitch card and reviews attractiveness gaps as advisory only, and check admission, the readable
 * projection, the outline-pause summary and the offline archive all carry the card without changing a pitch-free outline.
 */
import { expect, it } from 'vitest'
import { assembleNovelArchive, buildNovelArchiveModel } from '../src/archive-model.ts'
import { artifactMarkdown, legacyArtifactMarkdown } from '../src/artifact-markdown.ts'
import { parseArtifactId, parseNovelId, type Artifact } from '../src/contracts.ts'
import { nativeStageOutputSchema } from '../src/native-stage-schema.ts'
import { buildStagePrompt, CURRENT_PROMPT_VERSION, PROMPT_VERSIONS, type PromptVersion } from '../src/stage-prompts.ts'
import { StageOutputSchemas } from '../src/stage-output.ts'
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

/** Wording that exists only in the version-24 book-outline and book-outline-review prompts. */
const V24_MARKERS = [
  '3 秒钩子', 'titleOptions', 'oneLineHook', 'cheatExamples', 'coreRelationLock', 'mustSeeScenes',
  '瘸腿放进去立马正常', '问道长生', '青云纪', '阶段小高潮', '孤立单刷', '触发硬返修', '3 秒抓人', '结构化 pitch',
] as const

const pitch = {
  titleOptions: ['瘸腿进炉，废丹翻倍', '丹炉认主，宗门欠我一条命', '一颗废丹掰开变两颗'],
  oneLineHook: '开局被扔进废丹炉，腿还是瘸的，炉子认主后废丹放进去能变两颗。',
  cheatExamples: ['瘸腿放进去立马正常', '一颗丹药掰开放进去变两颗'],
  coreRelationLock: '师姐知道炉子认主，但她欠的命债只有主角能还，谁也单刷不了。',
  mustSeeScenes: ['当众把废丹掰开变两颗', '瘸腿走进丹炉再走出来', '大殿上身份曝光，打脸的人跪成一排'],
}

const overview = '守灯人林澜发现雾港的航标被人连夜调换，失踪的船队正顺着假灯光驶进暗礁。她借修灯的差事摸查港务仓，越查越发现调换航标的人就在灯塔脚下。'
const beats = '第1章 林澜沿着假灯光走进暗礁区，差点被潮水困死；章末她捡到一枚不属于港务局的铜牌。'
const storyMarkdown = `## 故事简介\n\n${overview}\n\n## 分章剧情梗概\n\n${beats}`

function bookPrompt(version: PromptVersion): string {
  return buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: version })
}

function bookReviewPrompt(version: PromptVersion): string {
  return buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: version })
}

function outlineArtifact(text: string): Artifact {
  return { id: artifactId, novelId, kind: 'book-outline', revision: 1, text, chars: [...text].length, bytes: Buffer.byteLength(text) }
}

const admittedBook = {
  version: 1 as const,
  inputRefs: [source],
  contentMarkdown: 'A harbor mystery.',
  ending: 'The missing ship returns.',
  characterArcs: [{ character: 'Keeper', development: 'Learns to trust.' }],
  chapters: [{ chapterNumber: 1, title: 'Fog', purpose: 'Find the manifest.', obligations: [{ id: 'manifest', description: 'Recover the hidden manifest.' }] }],
}

it('records version 25 for new runs and keeps every earlier version rebuildable', () => {
  expect(CURRENT_PROMPT_VERSION).toBe(26)
  expect(PROMPT_VERSIONS).toContain(24)
  expect(PROMPT_VERSIONS).toContain(25)
  expect(PROMPT_VERSIONS.at(-1)).toBe(26)
  expect([...PROMPT_VERSIONS]).toEqual([...PROMPT_VERSIONS].sort((left, right) => left - right))
  expect(new Set(PROMPT_VERSIONS).size).toBe(PROMPT_VERSIONS.length)
})

it('keeps versions 1–23 free of the chart-hook sentences and of the published pitch field', () => {
  for (const version of PROMPT_VERSIONS.filter(item => item < 24)) {
    const book = bookPrompt(version)
    const review = bookReviewPrompt(version)
    for (const marker of V24_MARKERS) {
      expect(book, `book-outline v${version} ${marker}`).not.toContain(marker)
      expect(review, `review v${version} ${marker}`).not.toContain(marker)
    }
    expect(JSON.stringify(nativeStageOutputSchema('book-outline', version)), `schema v${version}`).not.toContain('"pitch"')
  }
  // Within each published artifact-id era, the book-outline schema is one frozen object. Version 16 only rewrites
  // the identifier pattern; it does not add fields. Version 24 must not move any of those bytes.
  for (const [from, to] of [[1, 6], [7, 15], [16, 23]] as const) {
    const frozen = JSON.stringify(nativeStageOutputSchema('book-outline', from as PromptVersion))
    for (const version of PROMPT_VERSIONS.filter(item => item >= from && item <= to)) {
      expect(JSON.stringify(nativeStageOutputSchema('book-outline', version)), `schema v${version}`).toBe(frozen)
    }
  }
})

it('asks version 24 for a 3-second hook, a concrete cheat and a complete pitch card', () => {
  const book = bookPrompt(24)
  expect(book).toContain('3 秒钩子')
  expect(book).toContain('第一句必须直接砸进开局死局、强烈错位反差，或 2–4 行高能反差对话/名场面')
  expect(book).toContain('严禁以世界观科普、时代背景介绍或百科词条开篇')
  expect(book).toContain('2–3 个一眼能脑补的具体玩法画面')
  expect(book).toContain('获得神秘系统')
  expect(book).toContain('逆天机缘')
  expect(book).toContain('利益互锁或致命信息差')
  expect(book).toContain('非点下一章不可的追更悬念')
  expect(book).toContain('去 A 地 → 打 B → 拿宝物升级')
  expect(book).toContain('爽、笑或揪心的具体看点')
  expect(book).toContain('迫在眉睫的钩子或危机')
  expect(book).toContain('每 3–5 章必须安排一次把局势掀翻的阶段小高潮兑现')
  expect(book).toContain('titleOptions')
  expect(book).toContain('oneLineHook')
  expect(book).toContain('30–80 字')
  expect(book).toContain('cheatExamples')
  expect(book).toContain('瘸腿放进去立马正常，一颗丹药掰开放进去变两颗')
  expect(book).toContain('coreRelationLock')
  expect(book).toContain('拒绝单刷工具人关系')
  expect(book).toContain('mustSeeScenes')
  expect(book).toContain('必看名场面')
  expect(book).toContain('《问道长生》')
  expect(book).toContain('《青云纪》')
  expect(book).toContain('严禁结构黑话或机器编号')
  // The version-22 reader document and the version-23 density rules stay underneath.
  expect(book).toContain('## 故事简介')
  expect(book).toContain('## 分章剧情梗概')
  expect(book).toContain('开篇即撞冲突')
  expect(bookPrompt(23)).not.toContain('titleOptions')
  expect(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 24 })).not.toContain('titleOptions')
  expect(buildStagePrompt({ ...base, kind: 'body', promptVersion: 24 })).not.toContain('titleOptions')
})

it('records chart-hook gaps as advisory style and never as a blocking rejection', () => {
  const review = bookReviewPrompt(24)
  expect(review).toContain('对照 contentMarkdown 与结构化 pitch')
  expect(review).toContain('3 秒抓人的死局、错位或反差')
  expect(review).toContain('抽象空洞')
  expect(review).toContain('孤立单刷')
  expect(review).toContain('平铺直叙的升级流水账')
  expect(review).toContain('阶段小高潮')
  expect(review).toContain('category 为 style、severity 为 advisory')
  expect(review).toContain('必须引用具体段落，并给出可执行的改写建议')
  expect(review).toContain('severity 必须为 advisory')
  expect(review).toContain('永远不得判 blocking，也不得因此拒收大纲或触发硬返修')
  // The version-22 plain-language note still sits in front of the version-24 note.
  expect(review.indexOf('永远不得判 blocking，也不得因此拒收大纲或要求返修')).toBeLessThan(review.indexOf('触发硬返修'))
  expect(bookReviewPrompt(23)).not.toContain('触发硬返修')
  expect(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'chapter-outline', promptVersion: 24 })).not.toContain('结构化 pitch')
})

it('publishes the optional pitch card and all five fields only on version 24', () => {
  const schema = nativeStageOutputSchema('book-outline', 24)
  const encoded = JSON.stringify(schema)
  expect(schema.required ?? []).not.toContain('pitch')
  expect(encoded).toContain('"pitch"')
  expect(encoded).toContain('Reader-facing market hook pitch card for prompt version 24+')
  const pitchNode = schema.properties?.pitch
  expect(pitchNode).toBeDefined()
  const pitchEncoded = JSON.stringify(pitchNode)
  for (const field of ['titleOptions', 'oneLineHook', 'cheatExamples', 'coreRelationLock', 'mustSeeScenes'] as const) {
    expect(pitchEncoded, field).toContain(`"${field}"`)
  }
  expect(pitchEncoded).toContain('Three hook-driven candidate book titles')
  expect(pitchEncoded).toContain('One-sentence high-contrast premise hook')
  expect(pitchEncoded).toContain('Two to three concrete, visualizable demonstrations')
  expect(pitchEncoded).toContain('Concrete mutual leverage')
  expect(pitchEncoded).toContain('Three signature payoff or reversal scenes')
  expect(JSON.stringify(pitchNode?.required ?? [])).not.toContain('titleOptions')
  expect(JSON.stringify(nativeStageOutputSchema('chapter-outline', 24))).not.toContain('"pitch"')
})

it('admits a version-24 outline and a historical outline, and rejects an unknown pitch field', () => {
  expect(StageOutputSchemas['book-outline'].parse(admittedBook)).toEqual(admittedBook)
  expect(StageOutputSchemas['book-outline'].parse({ ...admittedBook, pitch })).toEqual({ ...admittedBook, pitch })
  const withTarget = {
    ...admittedBook,
    chapters: [{ ...admittedBook.chapters[0]!, targetWords: 4000 }],
    pitch,
  }
  expect(StageOutputSchemas['book-outline'].parse(withTarget)).toEqual(withTarget)
  expect(StageOutputSchemas['book-outline'].safeParse({ ...admittedBook, pitch: { ...pitch, extra: 'no' } }).success).toBe(false)
  expect(StageOutputSchemas['book-outline'].safeParse({ ...admittedBook, pitch: { titleOptions: [] } }).success).toBe(false)
  expect(StageOutputSchemas['book-outline'].safeParse({ ...admittedBook, pitch: { oneLineHook: '   ' } }).success).toBe(false)
})

it('renders the hook card before the story and leaves a pitch-free outline byte for byte', () => {
  const plain = artifactMarkdown(outlineArtifact(JSON.stringify(admittedBook)))
  const empty = artifactMarkdown(outlineArtifact(JSON.stringify({ ...admittedBook, pitch: {} })))
  expect(empty).toBe(plain)
  expect(plain).not.toContain('Hook pitch')
  expect(plain).not.toContain('Candidate titles')
  expect(plain.startsWith('# Book outline\n\nA harbor mystery.\n\n## Ending\n\n')).toBe(true)
  // Legacy provenance prints the stored-text digest, so a different JSON cannot share that line. The projection itself
  // still adds no hook section when the card is absent or empty.
  expect(legacyArtifactMarkdown(outlineArtifact(JSON.stringify(admittedBook)))).not.toContain('Hook pitch')
  expect(legacyArtifactMarkdown(outlineArtifact(JSON.stringify({ ...admittedBook, pitch: {} })))).not.toContain('Hook pitch')

  const hooked = artifactMarkdown(outlineArtifact(JSON.stringify({ ...admittedBook, pitch })))
  expect(hooked.startsWith('# Book outline\n\n## Hook pitch\n\nCandidate titles\n\n')).toBe(true)
  expect(hooked.indexOf('## Hook pitch')).toBeLessThan(hooked.indexOf('A harbor mystery.'))
  const labels = ['Candidate titles', 'One-line hook', 'Concrete edge demos', 'Core relationship lock', 'Must-see scenes']
  for (let index = 1; index < labels.length; index += 1) {
    expect(hooked.indexOf(labels[index - 1]!), labels[index]).toBeLessThan(hooked.indexOf(labels[index]!))
  }
  expect(hooked.indexOf('Must-see scenes')).toBeLessThan(hooked.indexOf('A harbor mystery.'))
  for (const title of pitch.titleOptions) expect(hooked).toContain(title)
  expect(hooked).toContain(pitch.oneLineHook)
  for (const demo of pitch.cheatExamples) expect(hooked).toContain(demo)
  expect(hooked).toContain(pitch.coreRelationLock)
  for (const scene of pitch.mustSeeScenes) expect(hooked).toContain(scene)
  expect(hooked).toContain('## Ending')
  expect(hooked).toContain('The missing ship returns.')

  const hookOnly = { oneLineHook: pitch.oneLineHook }
  const partial = artifactMarkdown(outlineArtifact(JSON.stringify({ ...admittedBook, pitch: hookOnly })))
  expect(partial).toContain('## Hook pitch')
  expect(partial).toContain('One-line hook')
  expect(partial).toContain(pitch.oneLineHook)
  expect(partial).not.toContain('Candidate titles')
  expect(partial).not.toContain('Concrete edge demos')
  expect(partial).not.toContain('Core relationship lock')
  expect(partial).not.toContain('Must-see scenes')
})

it('keeps a pitch-free archive outline unchanged and passes a pitch card through', () => {
  const identity = 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc'
  const plain = assembleNovelArchive({
    novelId: identity, title: '雾港',
    bookOutline: { revision: 1, contentMarkdown: '林澜追查雾港。', ending: '船队返航。' },
  })
  const empty = assembleNovelArchive({
    novelId: identity, title: '雾港',
    bookOutline: { revision: 1, contentMarkdown: '林澜追查雾港。', ending: '船队返航。', pitch: {} },
  })
  expect(plain.bookOutline).not.toHaveProperty('pitch')
  expect(empty.bookOutline).toEqual(plain.bookOutline)
  const hooked = assembleNovelArchive({
    novelId: identity, title: '雾港',
    bookOutline: { revision: 2, contentMarkdown: '林澜追查雾港。', ending: '船队返航。', pitch },
  })
  expect(hooked.bookOutline?.pitch).toEqual(pitch)
  expect(hooked.bookOutline?.synopsis).toBe(plain.bookOutline?.synopsis)
  expect(hooked.bookOutline?.ending).toBe('船队返航。')
  const messy = assembleNovelArchive({
    novelId: identity, title: '雾港',
    bookOutline: {
      revision: 1, contentMarkdown: '林澜追查雾港。',
      ending: '船队返航。',
      pitch: { titleOptions: ['  瘸腿进炉  ', ''], oneLineHook: '   ', cheatExamples: ['  '], mustSeeScenes: ['当众翻倍'] },
    },
  })
  expect(messy.bookOutline?.pitch).toEqual({ titleOptions: ['瘸腿进炉'], mustSeeScenes: ['当众翻倍'] })
  expect(messy.bookOutline?.ending).toBe(plain.bookOutline?.ending)
})

it('shows the hook card before the story when a paused outline carries a pitch', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' }, intervene(stage, output) {
    if (stage.kind !== 'book-outline' || !('chapters' in output)) return output
    const book = StageOutputSchemas['book-outline'].parse(output)
    return { ...book, contentMarkdown: storyMarkdown, pitch }
  } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('awaiting_approval')
  const summary = outcome.value.awaitingApproval?.summary ?? ''
  expect(summary.startsWith('## 卖点与钩子\n\n')).toBe(true)
  expect(summary.indexOf('## 卖点与钩子')).toBeLessThan(summary.indexOf('## 故事简介'))
  expect(summary.indexOf('## 故事简介')).toBeLessThan(summary.indexOf('## 分章剧情梗概'))
  expect(summary).toContain('候选书名')
  expect(summary).toContain('一句话钩子')
  expect(summary).toContain('核心玩法画面')
  expect(summary).toContain('核心关系互锁')
  expect(summary).toContain('必看名场面')
  for (const title of pitch.titleOptions) expect(summary).toContain(title)
  expect(summary).toContain(pitch.oneLineHook)
  for (const demo of pitch.cheatExamples) expect(summary).toContain(demo)
  expect(summary).toContain(pitch.coreRelationLock)
  for (const scene of pitch.mustSeeScenes) expect(summary).toContain(scene)
  expect(summary).toContain(overview)
  expect(summary).toContain(beats)
  expect(summary.endsWith('…')).toBe(false)
  expect(outcome.value.awaitingApproval?.nextStepHint).toContain('卖点与钩子')
  const model = buildNovelArchiveModel(fixture.service, fixture.actor, fixture.novel.id)
  expect(model.bookOutline?.pitch).toEqual(pitch)
})

it('keeps a paused outline without a pitch on the historical story summary', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' }, intervene(stage: WritingFixtureStage, output: object) {
    if (stage.kind !== 'book-outline' || !('chapters' in output)) return output
    const book = StageOutputSchemas['book-outline'].parse(output)
    return { ...book, contentMarkdown: storyMarkdown }
  } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('awaiting_approval')
  expect(outcome.value.awaitingApproval?.summary).toBe(`## 故事简介\n\n${overview}\n\n## 分章剧情梗概\n\n${beats}`)
  expect(outcome.value.awaitingApproval?.summary).not.toContain('卖点与钩子')
  const model = buildNovelArchiveModel(fixture.service, fixture.actor, fixture.novel.id)
  expect(model.bookOutline).not.toHaveProperty('pitch')
  expect(model.bookOutline?.synopsis.length).toBeGreaterThan(0)
})
