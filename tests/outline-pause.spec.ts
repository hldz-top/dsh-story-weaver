/**
 * The outline review pause gate: after an outline passes system review, the run may pause at `awaiting_approval`
 * so its author reads the plain-language story, then either revises it or resumes writing.
 *
 * These cases drive the real runner path with the native writing fixture, which performs actual stage children,
 * reviewed publication, the offline HTML archive and durable run readback.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { parseRequestId, type ArtifactId } from '../src/contracts.ts'
import type { RunExecutionLimits } from '../src/run-store.ts'
import { StageOutputSchemas } from '../src/stage-output.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

type Fixture = Awaited<ReturnType<typeof useWritingFixture>>

function fulfilled<T>(outcome: PromiseSettledResult<T>): T {
  if (outcome.status === 'rejected') throw outcome.reason
  return outcome.value
}

/** The offline archive the paused run must have refreshed before it stopped, read from its real workspace file. */
async function archiveHtml(fixture: Fixture): Promise<string> {
  const directory = join(fixture.root, '.dsh-story', fixture.novel.id)
  const files = (await readdir(directory)).filter(name => name.endsWith('.html'))
  expect(files).toHaveLength(1)
  return readFile(join(directory, files[0]!), 'utf8')
}

/** @param fixture - Writing fixture. @param artifactId - Applied book-outline artifact. @returns Its stored reader-facing Markdown. */
function bookMarkdown(fixture: Fixture, artifactId: ArtifactId): string {
  const text = fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId }).text
  return (JSON.parse(text) as { contentMarkdown: string }).contentMarkdown
}

/** @param fixture - Writing fixture. @returns The applied book-outline head, which must exist once its review passed. */
function bookHead(fixture: Fixture) {
  const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'book-outline')
  if (head === undefined) throw new Error('Fixture run has no applied book outline')
  return head
}

/** @param fixture - Writing fixture. @returns Every book-outline candidate in history, in publication order. */
function bookHistory(fixture: Fixture) {
  return fixture.service.getManuscript(fixture.actor, fixture.novel.id).history.filter(item => item.target.kind === 'book-outline')
}

/** @param stage - Native child capture. @returns Every reader source it was served. */
function servedText(stage: WritingFixtureStage): string {
  return [...stage.sources.values()].map(source => source.text).join('\n')
}

it('pauses after the book outline with a plain summary, a synced archive and a resume hint, then completes on resume', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' } })
  const scope = { ...fixture.input, chapterCount: 1, throughChapter: 1 }
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(paused.status).toBe('awaiting_approval')
  expect(paused.error).toBeNull()
  expect(paused.approvedCheckpoints).toBeUndefined()
  const approval = paused.awaitingApproval
  if (approval === undefined) throw new Error('Paused run has no approval request')
  expect(approval.checkpoint).toBe('book-outline')
  expect(approval.artifactIds).toEqual([bookHead(fixture).artifact.id])
  expect(approval.summary.trim().length).toBeGreaterThan(0)
  // The fixture's outline carries no `## 故事简介`, so the whole reader-facing Markdown is the fallback summary.
  expect(approval.summary).toContain('林澜逐章查明航标的秘密')
  expect(approval.nextStepHint).toContain(paused.id)
  expect(approval.nextStepHint).toContain(bookHead(fixture).artifact.id)
  expect(approval.nextStepHint).toContain('story_revise')
  expect(approval.nextStepHint).toContain('story_resume')
  expect(approval.nextStepHint).toContain('retryUnknown')
  // The pause is a real stop before any chapter plan or prose, not a completed or failed run.
  const pausedBook = fixture.service.getManuscript(fixture.actor, fixture.novel.id)
  expect(pausedBook.appliedChapters).toEqual([])
  expect(pausedBook.heads.some(item => item.target.kind === 'chapter-outline')).toBe(false)
  // The offline archive was refreshed before the pause, so the author can inspect the outline immediately.
  const archive = await archiveHtml(fixture)
  expect(archive).toContain('雾港航标')
  expect(archive).toContain('林澜逐章查明航标的秘密')
  // The live card settled as a clean pause, not as a failure.
  const projection = fixture.ctx.sessionProjections.snapshot(fixture.parent.session).values['story-stage-deliveries']
  const progress = projection?.calls.flatMap(call => call.progress === undefined ? [] : [call.progress]).find(item => item.runId === paused.id)
  expect(progress).toMatchObject({ status: 'awaiting_approval', activeSteps: [] })
  expect(progress?.chapters.every(chapter => chapter.status !== 'failed')).toBe(true)

  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('completed')
  expect(resumed.awaitingApproval).toBeUndefined()
  expect(resumed.approvedCheckpoints).toEqual(['book-outline'])
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
  expect(fixture.ctx.agents.list()).toEqual([fixture.parent])
})

it('summarizes both the plain-language story overview and the chapter beats a version-22 outline provides', { timeout: 240_000 }, async () => {
  const overview = '守灯人林澜发现雾港的航标被人连夜调换，失踪的船队正是顺着假灯光驶进暗礁。她借修灯的差事摸查港务仓，越查越发现调换航标的人就在灯塔脚下。'
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' }, intervene(stage, output) {
    if (stage.kind !== 'book-outline' || !('chapters' in output)) return output
    const book = StageOutputSchemas['book-outline'].parse(output)
    return { ...book, contentMarkdown: `## 故事简介\n\n${overview}\n\n## 分章剧情梗概\n\n第1章 林澜沿着假灯光走进暗礁区，差点被潮水困死；章末她捡到一枚不属于港务局的铜牌。` }
  } })
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 })))
  expect(paused.status).toBe('awaiting_approval')
  expect(paused.awaitingApproval?.summary).toContain(overview)
  expect(paused.awaitingApproval?.summary).toContain('分章剧情梗概')
  expect(paused.awaitingApproval?.summary).toContain('铜牌')
  // The synced archive carries the same revised outline the summary was taken from.
  const archive = await archiveHtml(fixture)
  expect(archive).toContain('假灯光')
})

it('resumes the paused write run on a revised book outline without regenerating it or pausing again', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' } })
  const scope = { ...fixture.input, chapterCount: 1, throughChapter: 1 }
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(paused.status).toBe('awaiting_approval')
  const base = bookHead(fixture).artifact
  const instructions = '把结局改成林澜独自守塔，船队不再返航。'
  const revisionScope = { ...scope, mode: 'revise' as const, requestId: parseRequestId('revise-book-outline'), revision: { baseArtifactId: base.id, instructions } }
  // story_revise is a separate run; the paused write run does not hold the novel.
  const revised = fulfilled(await fixture.run(exec => fixture.runner.revise(exec, revisionScope)))
  expect(revised.status).toBe('completed')
  const revisedHead = bookHead(fixture).artifact
  expect(revisedHead.id).not.toBe(base.id)
  expect(bookMarkdown(fixture, revisedHead.id)).toContain(instructions)
  expect(bookHistory(fixture).map(item => item.status)).toEqual(['applied', 'applied'])

  const bookAttempts = paused.attempts.filter(attempt => attempt.key.startsWith('book-outline'))
  expect(bookAttempts.length).toBeGreaterThan(0)
  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('completed')
  expect(resumed.approvedCheckpoints).toEqual(['book-outline'])
  expect(resumed.awaitingApproval).toBeUndefined()
  // The resumed run reused the revised head: the book-outline attempts are exactly the ones the first pass made,
  // and no third book-outline candidate was published.
  expect(resumed.attempts.filter(attempt => attempt.key.startsWith('book-outline'))).toEqual(bookAttempts)
  expect(bookHead(fixture).artifact.id).toBe(revisedHead.id)
  expect(bookHistory(fixture)).toHaveLength(2)
  // The chapters that were planned after the revision were served the revised outline.
  const newChapterOutlines = [...fixture.stages.values()].filter(stage => stage.kind === 'chapter-outline' && servedText(stage).includes(instructions))
  expect(newChapterOutlines.length).toBeGreaterThan(0)
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
  expect(fixture.ctx.agents.list()).toEqual([fixture.parent])
})

it('pauses after the chapter outlines and writes every body to completion on resume', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'chapter-outline' } })
  const scope = { ...fixture.input, chapterCount: 1, throughChapter: 1 }
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(paused.status).toBe('awaiting_approval')
  const approval = paused.awaitingApproval
  if (approval === undefined) throw new Error('Paused run has no approval request')
  expect(approval.checkpoint).toBe('chapter-outline')
  const manuscript = fixture.service.getManuscript(fixture.actor, fixture.novel.id)
  const outlineHeads = manuscript.heads.filter(item => item.target.kind === 'chapter-outline')
  expect(approval.artifactIds).toEqual(outlineHeads.map(head => head.artifact.id))
  expect(approval.summary).toContain('第1章')
  expect(approval.summary).toContain('林澜走向第1处航标')
  expect(approval.nextStepHint).toContain(paused.id)
  expect(approval.nextStepHint).toContain('story_resume')
  expect(approval.nextStepHint).toContain('story_revise')
  // No prose exists yet, and the archive already carries the plan.
  expect(manuscript.appliedChapters).toEqual([])
  expect(await archiveHtml(fixture)).toContain('雾港航标')

  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('completed')
  expect(resumed.approvedCheckpoints).toEqual(['chapter-outline'])
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
  expect(fixture.ctx.agents.list()).toEqual([fixture.parent])
})

it('revises the chapter-2 outline while paused before any body exists, then resumes into both chapters', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'chapter-outline' } })
  const scope = { ...fixture.input, chapterCount: 2, throughChapter: 2 }
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(paused.status).toBe('awaiting_approval')
  expect(paused.error).toBeNull()
  expect(paused.awaitingApproval?.checkpoint).toBe('chapter-outline')
  // Both outlines are applied and no prose exists yet, so chapter 2's snapshot ceiling is still zero.
  const manuscript = fixture.service.getManuscript(fixture.actor, fixture.novel.id)
  expect(manuscript.appliedChapters).toEqual([])
  const outlines = manuscript.heads.flatMap(head => head.target.kind === 'chapter-outline' ? [{ artifact: head.artifact, chapterNumber: head.target.chapterNumber }] : [])
  expect(outlines.map(head => head.chapterNumber).sort()).toEqual([1, 2])
  const base = outlines.find(head => head.chapterNumber === 2)
  if (base === undefined) throw new Error('Paused run has no chapter-2 outline head')
  const instructions = '把第2章改成林澜在灯塔顶楼发现被调换的灯芯，删掉登船核对。'
  const revisionScope = { ...scope, mode: 'revise' as const, requestId: parseRequestId('revise-chapter-outline-2'), revision: { baseArtifactId: base.artifact.id, instructions } }
  // story_revise is a separate run, and chapter 2 has no applied chapter 1 to demand.
  const revised = fulfilled(await fixture.run(exec => fixture.runner.revise(exec, revisionScope)))
  expect(revised.error).toBeNull()
  expect(revised.status).toBe('completed')
  const revisedHead = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(head => head.target.kind === 'chapter-outline' && head.target.chapterNumber === 2)
  if (revisedHead === undefined) throw new Error('Chapter-2 revision was not applied')
  expect(revisedHead).toMatchObject({ revisionOf: base.artifact.id, status: 'applied', stale: false })
  expect(revisedHead.artifact.id).not.toBe(base.artifact.id)
  expect(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: revisedHead.artifact.id }).text).toContain(instructions)
  // Resuming approves the pause and writes both chapters from the revised chapter-2 outline.
  const outlineAttempts = paused.attempts.filter(attempt => attempt.key.startsWith('chapter-outline'))
  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('completed')
  expect(resumed.awaitingApproval).toBeUndefined()
  expect(resumed.approvedCheckpoints).toEqual(['chapter-outline'])
  const final = fixture.service.getManuscript(fixture.actor, fixture.novel.id)
  expect(final.appliedChapters.map(chapter => chapter.chapterNumber)).toEqual([1, 2])
  expect(final.appliedChapters.every(chapter => !chapter.stale)).toBe(true)
  expect(final.heads.find(head => head.target.kind === 'chapter-outline' && head.target.chapterNumber === 2)?.artifact.id).toBe(revisedHead.artifact.id)
  // Neither outline was regenerated on resume, and the chapter-2 body actually read the revised outline.
  expect(resumed.attempts.filter(attempt => attempt.key.startsWith('chapter-outline'))).toEqual(outlineAttempts)
  const bodyChapter = (stage: WritingFixtureStage): number | undefined => stage.task !== null && 'chapterNumber' in stage.task ? stage.task.chapterNumber : undefined
  const revisedBodies = [...fixture.stages.values()].filter(stage => stage.kind === 'body' && bodyChapter(stage) === 2 && servedText(stage).includes(instructions))
  expect(revisedBodies).toHaveLength(1)
  const firstBodies = [...fixture.stages.values()].filter(stage => stage.kind === 'body' && bodyChapter(stage) === 1)
  expect(firstBodies).toHaveLength(1)
  expect(servedText(firstBodies[0]!)).not.toContain(instructions)
  expect(fixture.ctx.agents.list()).toEqual([fixture.parent])
})

it('writes straight through with no pause when the run captures none, and honours a per-call override', { timeout: 240_000 }, async () => {
  const configured = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' } })
  const overrideScope = { ...configured.input, chapterCount: 1, throughChapter: 1, pauseAfterOutline: 'none' as const }
  const overridden = fulfilled(await configured.run(exec => configured.runner.start(exec, overrideScope)))
  expect(overridden.status).toBe('completed')
  expect(overridden.awaitingApproval).toBeUndefined()
  // The override is captured on the run exactly like a configured value.
  expect(overridden.executionLimits.outlineReviewPause).toBe('none')

  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'none' } })
  const scope = { ...fixture.input, chapterCount: 1, throughChapter: 1 }
  const completed = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(completed.status).toBe('completed')
  expect(completed.awaitingApproval).toBeUndefined()
  expect(completed.approvedCheckpoints).toBeUndefined()
  // No pause stage ran at all: the book outline, chapter outline and body were each captured once.
  expect([...fixture.stages.values()].filter(stage => stage.kind === 'book-outline')).toHaveLength(1)
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
})

it('does not pause a stored run that has no outlineReviewPause field', { timeout: 240_000 }, async () => {
  // The deployment would pause a new run, but this run was stored before the field existed.
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' } })
  const { outlineReviewPause: _pause, ...legacyLimits } = fixture.runner.limits as RunExecutionLimits
  const begun = await fixture.runs.begin(fixture.actor, {
    ...fixture.input, chapterCount: 1, throughChapter: 1, revision: null, executionLimits: legacyLimits,
    serviceLimits: { ...fixture.service.limits, ...fixture.service.researchLimits },
  })
  expect(begun.executionLimits).not.toHaveProperty('outlineReviewPause')
  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, begun.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('completed')
  expect(resumed.awaitingApproval).toBeUndefined()
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
})

it('stops an awaiting-approval run cleanly instead of reporting a failure', { timeout: 240_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'book-outline' } })
  const scope = { ...fixture.input, chapterCount: 1, throughChapter: 1 }
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(paused.status).toBe('awaiting_approval')
  const stopped = fulfilled(await fixture.run(exec => fixture.runner.stop(exec, paused.id)))
  expect(stopped.status).toBe('stopped')
  expect(stopped.error).toBe('Stopped by the author.')
  expect(stopped.awaitingApproval).toBeUndefined()
  // The applied outline and its history survive the stop; only the waiting state is cleared.
  expect(bookHead(fixture).artifact.id).toBe(paused.awaitingApproval?.artifactIds[0])
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toEqual([])
  expect(fixture.ctx.agents.list()).toEqual([fixture.parent])
})
