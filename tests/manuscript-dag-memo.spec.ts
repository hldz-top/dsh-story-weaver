/**
 * Per-call DAG memoization for long continuation chains.
 * Chapter k's reviewed continuity snapshot cites every earlier snapshot plus its own body and actual continuity, so a
 * single `getManuscript()`/`getSettings()` walk used to revisit the same records along every path (exponential in the
 * chapter count). These cases pin the linear behavior and every semantic the caches must not weaken: cycle detection,
 * stored-artifact tampering and stale propagation.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { expect, it } from 'vitest'
import { parseRequestId, type Actor, type ArtifactId, type NovelId } from '../src/contracts.ts'
import type { ManuscriptCandidateView } from '../src/manuscript.ts'
import type { ArtifactRecord, NovelRecord } from '../src/records.ts'
import type { ReviewCategory } from '../src/stage-output.ts'
import type { SettingsCandidateView } from '../src/settings.ts'
import { useStorage } from './support/storage.ts'

const limits = { maxArtifactBytes: 131072, maxReadChars: 4096 }
const child = brandString<SessionId>('native-writer')
const reviewer = brandString<SessionId>('native-reviewer')
const CHAPTERS = 15
const ALL_CHECKS: readonly ReviewCategory[] = ['completeness', 'consistency', 'obligations', 'continuity', 'length']
type Fixture = Awaited<ReturnType<typeof useStorage>>
/** One durable novel plus the ids the tamper and staleness cases rewrite. */
interface Story {
  readonly h: Fixture
  readonly actor: Actor
  readonly novelId: NovelId
  readonly collectionId: ArtifactId
  readonly planId: ArtifactId
  readonly bodies: readonly ArtifactId[]
  readonly snapshots: readonly ArtifactId[]
}

function bodyText(chapter: number): string {
  return `第${chapter}章` + '文'.repeat(3002)
}

/** One passing review over exact candidate inputs; evidence quotes the reviewed text so admission stays exact. */
async function reviewCandidate(h: Fixture, actor: Actor, novelId: NovelId, candidate: ManuscriptCandidateView,
  requestId: string, quote: string, checks: readonly ReviewCategory[] = ALL_CHECKS): Promise<ArtifactId> {
  const evidence = [{ artifactId: candidate.artifact.id, quote }]
  const reviewed = await h.service.saveManuscriptReview(actor, { novelId, candidateId: candidate.artifact.id, expectedReviewId: candidate.review?.id ?? null,
    requestId: parseRequestId(requestId), childSessionId: reviewer, output: { version: 1, reviewed: { artifactId: candidate.artifact.id }, inputRefs: candidate.inputRefs,
      checks: checks.map(category => ({ category, summary: 'The relevant requirement is met.', evidence })), issues: [] } })
  if (reviewed.review === null) throw new Error(`Missing fixture review: ${requestId}`)
  return reviewed.review.id
}

/** One passing settings review over exact dimension inputs. */
async function reviewSettings(h: Fixture, actor: Actor, novelId: NovelId, candidate: SettingsCandidateView, requestId: string, quote: string): Promise<ArtifactId> {
  const evidence = [{ artifactId: candidate.artifact.id, quote }]
  const reviewed = await h.service.saveSettingsReview(actor, { novelId, candidateId: candidate.artifact.id, expectedReviewId: candidate.review?.id ?? null,
    requestId: parseRequestId(requestId), childSessionId: reviewer, output: { version: 1, reviewed: { artifactId: candidate.artifact.id }, inputRefs: candidate.inputRefs,
      checks: [{ category: 'completeness', summary: 'The dimension is complete.', evidence }, { category: 'consistency', summary: 'It matches the brief.', evidence }], issues: [] } })
  if (reviewed.review === null) throw new Error(`Missing settings review: ${requestId}`)
  return reviewed.review.id
}

/** Five adopted settings dimensions with a dependency chain (a1 -> a5 -> b1 -> b2 -> b8) and their collection. */
async function adoptSettings(h: Fixture, actor: Actor, novelId: NovelId, planId: ArtifactId): Promise<ArtifactId> {
  for (const code of ['a1', 'a5', 'b1', 'b2', 'b8']) {
    const inputRefs = h.service.settingsInputs(actor, novelId, code, planId).map(ref => ({ artifactId: ref.id }))
    const output = { version: 1, dimensionCode: code, inputRefs, facts: [{ id: `fact-${code}`, statement: `维度 ${code} 已确定。` }], contentMarkdown: `维度${code}` }
    const candidate = await h.service.saveSettingsCandidate(actor, { novelId, requestId: parseRequestId(`settings-${code}`), dimensionCode: code,
      researchPlanId: planId, childSessionId: child, output })
    const reviewId = await reviewSettings(h, actor, novelId, candidate, `settings-review-${code}`, `维度${code}`)
    await h.service.applySettingsCandidate(actor, { novelId, candidateId: candidate.artifact.id, reviewId, expectedAppliedId: null })
  }
  const collection = await h.service.assembleSettings(actor, { novelId, requestId: parseRequestId('collection'), selectedCodes: ['b8'] })
  const collectionReview = await reviewCandidate(h, actor, novelId, collection, 'collection-review', '维度a1', ['completeness', 'consistency'])
  await h.service.applyManuscriptCandidate(actor, { novelId, candidateId: collection.artifact.id, reviewId: collectionReview, expectedAppliedId: null })
  return collection.artifact.id
}

/**
 * Build one novel whose applied chapter k snapshots cite snapshots 1..k-1 plus body(k) and continuity(k).
 * @param backend - Real storage provider under test.
 * @param chapters - Applied chapter count.
 * @returns The fixture, its novel, and the ids the tamper cases rewrite.
 */
async function buildStory(backend: 'json' | 'sqlite', chapters = CHAPTERS): Promise<Story> {
  const h = await useStorage(backend, limits)
  const actor: Actor = { workspace: h.root, sessionId: brandString<SessionId>('parent') }
  const novel = await h.service.createNovel(actor, { requestId: parseRequestId('create'), title: '雾港灯书', brief: '一部关于雾港与灯的长篇小说。' })
  const research = await h.service.startResearch(actor, { novelId: novel.id, requestId: parseRequestId('research'), briefArtifactId: novel.brief.id,
    questions: [{ id: 'genre', kind: 'creative', question: 'Choose the genre.', reason: 'An authorial decision.' }] }, 0)
  await h.service.completeSelectedResearch(actor, { novelId: novel.id, planId: research.planId, requestId: parseRequestId('evidence'),
    findings: [{ questionId: 'genre', callIds: [], selections: [], conclusion: 'A mystery.', adequate: true }] }, [])
  const planId = research.planId
  const collectionId = await adoptSettings(h, actor, novel.id, planId)

  const bookTarget = { kind: 'book-outline' as const, chapterCount: chapters }
  const bookContext = h.service.manuscriptInputs(actor, { novelId: novel.id, target: bookTarget, researchPlanId: planId })
  const book = await h.service.saveManuscriptCandidate(actor, { novelId: novel.id, requestId: parseRequestId('book'), target: bookTarget, researchPlanId: planId,
    childSessionId: child, output: { version: 1, inputRefs: bookContext.inputRefs.map(ref => ({ artifactId: ref.id })), contentMarkdown: '雾港灯书大纲。',
      ending: '灯被重新点亮。', characterArcs: [{ character: '林澜', development: '查明真相。' }],
      chapters: Array.from({ length: chapters }, (_, index) => ({ chapterNumber: index + 1, title: `第${index + 1}章`, purpose: `推进第${index + 1}章。`,
        obligations: [{ id: `o${index + 1}`, description: `第${index + 1}章目标达成。` }] })) } })
  const bookReview = await reviewCandidate(h, actor, novel.id, book, 'book-review', '雾港灯书大纲')
  await h.service.applyManuscriptCandidate(actor, { novelId: novel.id, candidateId: book.artifact.id, reviewId: bookReview, expectedAppliedId: null })

  const bodies: ArtifactId[] = []
  const snapshots: ArtifactId[] = []
  for (let chapter = 1; chapter <= chapters; chapter += 1) {
    const outlineTarget = { kind: 'chapter-outline' as const, chapterNumber: chapter }
    const outlineContext = h.service.manuscriptInputs(actor, { novelId: novel.id, target: outlineTarget, researchPlanId: planId })
    const outline = await h.service.saveManuscriptCandidate(actor, { novelId: novel.id, requestId: parseRequestId(`outline-${chapter}`), target: outlineTarget,
      researchPlanId: planId, childSessionId: child, output: { version: 1, inputRefs: outlineContext.inputRefs.map(ref => ({ artifactId: ref.id })),
        chapterNumber: chapter, title: `第${chapter}章`, targetWords: 3000, throughLine: `第${chapter}章主线。`, constraints: [],
        obligations: outlineContext.obligations, scenes: [{ id: `scene${chapter}`, purpose: `第${chapter}章目的。`, action: `第${chapter}章行动。`,
          obligationIds: outlineContext.obligations.map(obligation => obligation.id) }] } })
    const outlineReview = await reviewCandidate(h, actor, novel.id, outline, `outline-review-${chapter}`, `第${chapter}章`)
    await h.service.applyManuscriptCandidate(actor, { novelId: novel.id, candidateId: outline.artifact.id, reviewId: outlineReview, expectedAppliedId: null })

    const bodyTarget = { kind: 'body' as const, chapterNumber: chapter }
    const bodyContext = h.service.manuscriptInputs(actor, { novelId: novel.id, target: bodyTarget, researchPlanId: planId })
    const sceneId = bodyContext.sceneIds[0]
    if (sceneId === undefined) throw new Error(`Missing scene plan for chapter ${chapter}`)
    const body = await h.service.saveManuscriptCandidate(actor, { novelId: novel.id, requestId: parseRequestId(`body-${chapter}`), target: bodyTarget,
      researchPlanId: planId, childSessionId: child, output: { version: 1, inputRefs: bodyContext.inputRefs.map(ref => ({ artifactId: ref.id })),
        chapterNumber: chapter, scenes: [{ sceneId, text: bodyText(chapter) }] } })
    const bodyReview = await reviewCandidate(h, actor, novel.id, body, `body-review-${chapter}`, `第${chapter}章`)

    const continuityTarget = { kind: 'continuity' as const, chapterNumber: chapter, bodyId: body.artifact.id }
    const continuityContext = h.service.manuscriptInputs(actor, { novelId: novel.id, target: continuityTarget, researchPlanId: planId })
    const evidence = [{ artifactId: body.artifact.id, quote: `第${chapter}章` }]
    const continuity = await h.service.saveManuscriptCandidate(actor, { novelId: novel.id, requestId: parseRequestId(`continuity-${chapter}`),
      target: continuityTarget, researchPlanId: planId, childSessionId: child, output: { version: 1,
        inputRefs: continuityContext.inputRefs.map(ref => ({ artifactId: ref.id })), chapterNumber: chapter, summary: `第${chapter}章结束。`,
        characters: [{ name: `角色${chapter}`, state: '仍在雾港。' }], timeline: [{ event: `第${chapter}章事件。`, evidence }],
        obligations: continuityContext.obligations.map(obligation => ({ id: obligation.id, status: 'fulfilled' as const,
          explanation: `第${chapter}章记录了结果。`, evidence })) } })
    const continuityReview = await reviewCandidate(h, actor, novel.id, continuity, `continuity-review-${chapter}`, `第${chapter}章`)
    await h.service.applyChapter(actor, { novelId: novel.id, bodyId: body.artifact.id, bodyReviewId: bodyReview,
      continuityId: continuity.artifact.id, continuityReviewId: continuityReview, expectedBodyId: null, expectedContinuityId: null })

    const snapshotRefs = h.service.continuitySnapshotInputs(actor, { novelId: novel.id, chapterNumber: chapter,
      bodyId: body.artifact.id, continuityId: continuity.artifact.id })
    const snapshot = await h.service.saveContinuitySnapshot(actor, { novelId: novel.id, requestId: parseRequestId(`snapshot-${chapter}`),
      chapterNumber: chapter, bodyId: body.artifact.id, continuityId: continuity.artifact.id, childSessionId: child,
      output: { version: 1, inputRefs: snapshotRefs.map(ref => ({ artifactId: ref.id })), chapterNumber: chapter,
        characterStatus: [{ name: `角色${chapter}`, status: '仍在雾港。' }], unrecoveredForeshadowing: [], usedPlotBridges: [{ note: `第${chapter}章结束。` }] } })
    const snapshotReview = await reviewCandidate(h, actor, novel.id, snapshot, `snapshot-review-${chapter}`, `角色${chapter}`, ['consistency', 'continuity'])
    await h.service.attachContinuitySnapshot(actor, { novelId: novel.id, chapterNumber: chapter, bodyId: body.artifact.id,
      continuityId: continuity.artifact.id, snapshotId: snapshot.artifact.id, reviewId: snapshotReview })
    bodies.push(body.artifact.id)
    snapshots.push(snapshot.artifact.id)
  }
  return { h, actor, novelId: novel.id, collectionId, planId, bodies, snapshots }
}

/** Every message on the wrapped cause chain, so a refusal names its actual reason. */
function reasons(error: unknown): string {
  const messages: string[] = []
  let current: unknown = error
  while (current instanceof Error) {
    messages.push(current.message)
    current = (current as { cause?: unknown }).cause
  }
  return messages.join(' | ')
}

/** Run a call that must refuse, and return what it threw. */
function captured(run: () => unknown): unknown {
  try {
    run()
  } catch (cause) {
    return cause
  }
  throw new Error('Expected the call to throw')
}

it('validates a 15-chapter snapshot DAG in linear time and reports it as current', { timeout: 120_000 }, async () => {
  const { h, actor, novelId } = await buildStory('json')
  const manuscriptStarted = performance.now()
  const manuscript = h.service.getManuscript(actor, novelId)
  const manuscriptMs = performance.now() - manuscriptStarted
  // 15 outlines + 15 bodies + 15 continuities + 15 snapshots + the settings collection and the book outline.
  expect(manuscript.history).toHaveLength(62)
  expect(manuscript.appliedChapters.map(chapter => chapter.chapterNumber)).toEqual(Array.from({ length: CHAPTERS }, (_, index) => index + 1))
  expect(manuscript.appliedChapters.every(chapter => chapter.snapshot !== null && chapter.stale === false && chapter.changedInputs.length === 0)).toBe(true)
  expect(manuscript.history.every(item => item.status === 'applied' && item.stale === false && item.changedInputs.length === 0)).toBe(true)
  expect(manuscript.heads).toHaveLength(CHAPTERS + 2)
  const snapshots = manuscript.history.filter(item => item.target.kind === 'continuity-snapshot')
  expect(snapshots).toHaveLength(CHAPTERS)
  // Snapshot k cites snapshots 1..k-1 plus its own body and continuity: a quadratic edge count the traversal must not follow repeatedly.
  expect(snapshots.reduce((edges, snapshot) => edges + snapshot.inputRefs.length, 0)).toBe(CHAPTERS * 2 + (CHAPTERS * (CHAPTERS - 1)) / 2)
  expect(manuscriptMs).toBeLessThan(2000)

  const settingsStarted = performance.now()
  const settings = h.service.getSettings(actor, novelId)
  const settingsMs = performance.now() - settingsStarted
  expect(settings.applied.map(item => item.dimensionCode)).toEqual(['a1', 'a5', 'b1', 'b2', 'b8'])
  expect(settings.history).toHaveLength(5)
  expect(settings.history.every(item => item.status === 'applied' && item.stale === false)).toBe(true)
  expect(settingsMs).toBeLessThan(2000)
})

it('reads the same DAG from sqlite storage within the same bound', { timeout: 120_000 }, async () => {
  const { h, actor, novelId } = await buildStory('sqlite', 6)
  const started = performance.now()
  const manuscript = h.service.getManuscript(actor, novelId)
  const elapsed = performance.now() - started
  expect(manuscript.appliedChapters).toHaveLength(6)
  expect(manuscript.appliedChapters.every(chapter => chapter.stale === false && chapter.snapshot !== null)).toBe(true)
  expect(manuscript.history.every(item => item.stale === false)).toBe(true)
  expect(elapsed).toBeLessThan(2000)
})

it('still rejects an in-call input cycle as a corrupt artifact', { timeout: 120_000 }, async () => {
  const { h, actor, novelId, snapshots } = await buildStory('json', 6)
  expect(h.service.getManuscript(actor, novelId).appliedChapters).toHaveLength(6)
  await h.service.close()
  const path = join(h.root, 'data', 'story_writing.json')
  const stored: { tables: { novels: Record<string, NovelRecord>; artifacts: Record<string, ArtifactRecord> } } = JSON.parse(await readFile(path, 'utf8'))
  const novel = stored.tables.novels[novelId]
  if (novel === undefined) throw new Error('Missing fixture novel')
  const first = novel.manuscriptHistory.find(item => item.artifact.id === snapshots[0])
  const second = snapshots[1]
  if (first === undefined || second === undefined) throw new Error('Missing fixture snapshots')
  // Snapshot 2 already cites snapshot 1; making snapshot 1 cite snapshot 2 closes the cycle.
  first.inputRefs = [...first.inputRefs, { artifactId: second }]
  await writeFile(path, JSON.stringify(stored))
  await h.restart()
  const failure = captured(() => h.service.getManuscript(actor, novelId))
  expect(failure).toMatchObject({ code: 'corrupt-artifact' })
  expect(reasons(failure)).toMatch(/cycle/i)
})

it('still rejects a tampered stored artifact as a corrupt artifact', { timeout: 120_000 }, async () => {
  const { h, actor, novelId, bodies } = await buildStory('json', 6)
  expect(h.service.getManuscript(actor, novelId).appliedChapters).toHaveLength(6)
  await h.service.close()
  const path = join(h.root, 'data', 'story_writing.json')
  const stored: { tables: { novels: Record<string, NovelRecord>; artifacts: Record<string, ArtifactRecord> } } = JSON.parse(await readFile(path, 'utf8'))
  const target = bodies[2]
  if (target === undefined) throw new Error('Missing fixture body')
  const artifact = stored.tables.artifacts[target]
  if (artifact === undefined) throw new Error('Missing fixture body artifact')
  // Same length, same UTF-8 byte count: only the publication receipt can notice this substitution.
  const tampered = artifact.text.replace('第3章', '第9章')
  if (tampered === artifact.text || tampered.length !== artifact.text.length) throw new Error('Tampered body must keep its stored length')
  artifact.text = tampered
  await writeFile(path, JSON.stringify(stored))
  await h.restart()
  const failure = captured(() => h.service.getManuscript(actor, novelId))
  expect(failure).toMatchObject({ code: 'corrupt-artifact' })
  expect(reasons(failure)).toMatch(/receipt/i)
})

it('propagates staleness from an upstream settings version and from a brief edit', { timeout: 120_000 }, async () => {
  const { h, actor, novelId, collectionId, planId } = await buildStory('json', 6)
  const before = h.service.getManuscript(actor, novelId)
  expect(before.history.every(item => item.stale === false)).toBe(true)
  expect(h.service.getSettings(actor, novelId).history.every(item => item.stale === false)).toBe(true)

  // A newer applied version of a1 supersedes the dimension artifact the settings collection cites.
  const head = h.service.getSettings(actor, novelId).applied.find(item => item.dimensionCode === 'a1')
  if (head === undefined) throw new Error('Missing fixture a1 head')
  const inputRefs = h.service.settingsInputs(actor, novelId, 'a1', planId, head.artifact.id).map(ref => ({ artifactId: ref.id }))
  const revision = await h.service.saveSettingsCandidate(actor, { novelId, requestId: parseRequestId('settings-a1-revision'), dimensionCode: 'a1',
    researchPlanId: planId, childSessionId: child, revisionOf: head.artifact.id,
    output: { version: 1, dimensionCode: 'a1', inputRefs, facts: [{ id: 'fact-a1-new', statement: '维度 a1 更新。' }], contentMarkdown: '维度a1更新' } })
  const revisionReview = await reviewSettings(h, actor, novelId, revision, 'settings-a1-revision-review', '维度a1更新')
  await h.service.applySettingsCandidate(actor, { novelId, candidateId: revision.artifact.id, reviewId: revisionReview, expectedAppliedId: head.artifact.id })
  expect(h.service.getSettings(actor, novelId).applied.find(item => item.dimensionCode === 'a1')?.artifact.id).toBe(revision.artifact.id)

  const afterSettings = h.service.getManuscript(actor, novelId)
  expect(afterSettings.history.every(item => item.stale)).toBe(true)
  expect(afterSettings.appliedChapters.every(chapter => chapter.stale && chapter.changedInputs.length > 0)).toBe(true)
  const firstBody = afterSettings.history.find(item => item.target.kind === 'body' && item.target.chapterNumber === 1)
  if (firstBody === undefined) throw new Error('Missing fixture body view')
  expect(firstBody.changedInputs.map(ref => ref.artifactId)).toContain(collectionId)
  expect(() => h.service.manuscriptInputs(actor, { novelId, researchPlanId: planId, target: { kind: 'chapter-outline', chapterNumber: 7 } })).toThrow()

  // Editing the brief marks the dimension versions stale too, so both the settings view and the chapters report it.
  await h.service.saveBrief(actor, { novelId, requestId: parseRequestId('edit-brief'), expectedRevision: 1, text: '把故事搬到山上。' })
  const settings = h.service.getSettings(actor, novelId)
  expect(settings.history.every(item => item.stale)).toBe(true)
  expect(settings.applied.every(item => item.stale)).toBe(true)
  const afterBrief = h.service.getManuscript(actor, novelId)
  expect(afterBrief.history.every(item => item.stale)).toBe(true)
  expect(afterBrief.appliedChapters.every(chapter => chapter.stale)).toBe(true)
  const staleBody = afterBrief.history.find(item => item.target.kind === 'body' && item.target.chapterNumber === 1)
  if (staleBody === undefined) throw new Error('Missing fixture body view')
  expect(staleBody.changedInputs.length).toBeGreaterThan(0)
})

