/** Live run progress reports actual runner transitions: phases, stage labels, real repair rounds and chapter states. */
import { describe, expect, it } from 'vitest'
import { chapterNumberOfStageKey, keyRepairRound, RunProgressTracker, type RunProgressSnapshot } from '../src/run-progress.ts'
import { parseStoryRunProgress } from '../src/stage-delivery.ts'
import { RUN_PROGRESS_RECORD_TYPE } from '../src/stage-deliveries.ts'
import { normalizeWritingModel } from '../src/writing-model.ts'
import { useWritingFixture } from './support/writing-fixture.ts'

/** A tracker over a three-chapter write whose first chapter is already applied. */
function trackerOf(operation: 'write' | 'update' | 'revise' = 'write') {
  const emitted: RunProgressSnapshot[] = []
  const tracker = new RunProgressTracker({
    runId: 'run_11111111-1111-4111-8111-111111111111', operation, targetChapters: [1, 2, 3],
    chapters: [{ chapterNumber: 1, status: 'completed' }, { chapterNumber: 2, status: 'pending' }, { chapterNumber: 3, status: 'pending' }],
  }, progress => emitted.push(progress))
  return { tracker, emitted }
}

describe('repair rounds named by a durable stage key', () => {
  it.each([
    ['settings/batch/a1/draft', 0],
    ['settings/batch/a1/draft/repair/1', 1],
    ['settings/batch/a1/draft/candidate/2', 2],
    ['settings/batch/a1/draft/candidate/0', 0],
    ['settings/repair/a1-e5/save/e5', 0],
    ['settings/collection/0/review', 0],
    ['settings/collection/1/review', 1],
    ['settings/collection/2/review/3', 2],
    ['body/1/candidate/0', 0],
    ['body/1/candidate/3', 3],
    ['body/1/review/citations', 1],
    ['polish/1/candidate/1', 1],
    ['polish/1/repair/1', 1],
    ['chapter-outline/2/citation', 1],
    ['settings/5/e5/card/1', 1],
    ['revision/artifact_22222222-2222-4222-8222-222222222222/body/2', 0],
    ['continuity/1', 0],
  ])('%s is repair round %i', (key, round) => {
    expect(keyRepairRound(key)).toBe(round)
  })
})

describe('the chapter a stage key names', () => {
  it.each([
    ['body/3/candidate/1', 3],
    ['polish/3/candidate/0', 3],
    ['polish/2/candidate/1', 2],
    ['body/2', 2],
    ['chapter-outline/1', 1],
    ['continuity/12', 12],
    ['continuity-snapshot/4/host', 4],
    ['revision/artifact_22222222-2222-4222-8222-222222222222/chapter-outline/7', 7],
    ['settings/batch/a1/draft', undefined],
    ['settings/collection/0/review', undefined],
    ['body/0', undefined],
  ])('%s names chapter %s', (key, chapter) => {
    expect(chapterNumberOfStageKey(key)).toBe(chapter)
  })
})

describe('the tracker snapshot', () => {
  it('starts from the registered phase and the manuscript already applied', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    expect(emitted).toHaveLength(1)
    expect(emitted[0]).toEqual({
      runId: 'run_11111111-1111-4111-8111-111111111111', operation: 'write', status: 'running', phase: 'settings',
      completedPhases: [], targetChapters: [1, 2, 3],
      chapters: [{ chapterNumber: 1, status: 'completed' }, { chapterNumber: 2, status: 'pending' }, { chapterNumber: 3, status: 'pending' }],
      activeSteps: [],
    })
    expect('failedStepLabel' in emitted[0]!).toBe(false)
    // Every emitted value satisfies the Client wire parser, so the card never receives a malformed value.
    expect(parseStoryRunProgress({ ...emitted[0]!, updatedAtSeq: 1 })).toMatchObject({ phase: 'settings', status: 'running' })
  })

  it('reports a revision from its own first phase', () => {
    const { tracker, emitted } = trackerOf('revise')
    tracker.start()
    expect(emitted[0]!.phase).toBe('chapter-outline')
    expect(emitted[0]!.operation).toBe('revise')
  })

  it('emits only real transitions, and a repeated transition emits nothing', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    tracker.setPhase('settings')
    tracker.chapter(2, 'pending')
    expect(emitted).toHaveLength(1)
    tracker.completePhase('settings')
    tracker.completePhase('settings')
    tracker.setPhase('book-outline')
    tracker.setPhase('book-outline')
    tracker.completePhase('book-outline')
    tracker.setPhase('chapter-outline')
    expect(emitted).toHaveLength(5)
    expect(emitted.at(-1)).toMatchObject({ phase: 'chapter-outline', completedPhases: ['settings', 'book-outline'] })
  })

  it('tracks an active step by attempt id, its label, its real repair round and its chapter', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    tracker.chapter(2, 'outline')
    tracker.beginStep({ id: 'attempt-a', label: '第2章章纲·重试1', repairRound: 1, chapterNumber: 2 })
    const running = emitted.at(-1)!
    expect(running.activeSteps).toEqual([{ label: '第2章章纲·重试1', repairRound: 1, chapterNumber: 2 }])
    expect(running.chapters.find(chapter => chapter.chapterNumber === 2)).toEqual({ chapterNumber: 2, status: 'outline', stepLabel: '第2章章纲·重试1', repairRound: 1 })
    tracker.chapter(2, 'body', { stepLabel: '第2章正文', repairRound: 2 })
    expect(emitted.at(-1)!.chapters.find(chapter => chapter.chapterNumber === 2)).toEqual({ chapterNumber: 2, status: 'body', stepLabel: '第2章正文', repairRound: 2 })
    tracker.endStep('attempt-a')
    expect(emitted.at(-1)!.activeSteps).toEqual([])
    expect(emitted.at(-1)!.chapters.find(chapter => chapter.chapterNumber === 2)).toEqual({ chapterNumber: 2, status: 'body', repairRound: 2 })
    // A finished chapter keeps the real repair count so the card can still show its returns.
    tracker.chapter(2, 'completed')
    expect(emitted.at(-1)!.chapters.find(chapter => chapter.chapterNumber === 2)).toEqual({ chapterNumber: 2, status: 'completed', repairRound: 2 })
    // Ending an unknown attempt changes nothing.
    const before = emitted.length
    tracker.endStep('attempt-unknown')
    expect(emitted).toHaveLength(before)
  })

  it('keeps the failing step as the breakpoint and marks in-flight chapters failed', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    tracker.chapter(2, 'body', { stepLabel: '第2章正文' })
    tracker.chapter(3, 'outline')
    tracker.beginStep({ id: 'attempt-b', label: '第2章正文', repairRound: 1, chapterNumber: 2 })
    tracker.failStep('attempt-b')
    expect(emitted.at(-1)!.failedStepLabel).toBe('第2章正文')
    expect(emitted.at(-1)!.activeSteps).toEqual([])
    tracker.settle('failed')
    const settled = emitted.at(-1)!
    expect(settled.status).toBe('failed')
    expect(settled.failedStepLabel).toBe('第2章正文')
    expect(settled.chapters).toEqual([
      { chapterNumber: 1, status: 'completed' },
      { chapterNumber: 2, status: 'failed' },
      { chapterNumber: 3, status: 'failed' },
    ])
    expect(parseStoryRunProgress({ ...settled, updatedAtSeq: 9 })).toMatchObject({ status: 'failed', failedStepLabel: '第2章正文' })
  })

  it('settles a paused run as awaiting approval without marking planned chapters failed', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    tracker.setPhase('book-outline')
    tracker.completePhase('settings')
    tracker.chapter(2, 'outline', { stepLabel: '第2章章纲' })
    tracker.beginStep({ id: 'attempt-approval', label: '第2章章纲', repairRound: 0, chapterNumber: 2 })
    tracker.endStep('attempt-approval')
    tracker.settle('awaiting_approval')
    const settled = emitted.at(-1)!
    expect(settled.status).toBe('awaiting_approval')
    // The pause is clean: a completed chapter stays completed, a planned chapter stays planned, nothing turns red.
    expect(settled.chapters).toEqual([
      { chapterNumber: 1, status: 'completed' },
      { chapterNumber: 2, status: 'outline' },
      { chapterNumber: 3, status: 'pending' },
    ])
    expect(settled.activeSteps).toEqual([])
    expect(settled).not.toHaveProperty('failedStepLabel')
    expect(parseStoryRunProgress({ ...settled, updatedAtSeq: 11 })).toMatchObject({ status: 'awaiting_approval', phase: 'book-outline' })
  })

  it('reports a stopped run the same way and a completed run as every requested chapter completed', () => {
    const stopped = trackerOf()
    stopped.tracker.start()
    stopped.tracker.beginStep({ id: 'step', label: '第3章章纲', repairRound: 0, chapterNumber: 3 })
    stopped.tracker.failStep('step')
    stopped.tracker.settle('stopped')
    expect(stopped.emitted.at(-1)).toMatchObject({ status: 'stopped', failedStepLabel: '第3章章纲' })
    const done = trackerOf()
    done.tracker.start()
    done.tracker.chapter(2, 'continuity')
    done.tracker.settle('completed')
    expect(done.emitted.at(-1)!.chapters.map(chapter => chapter.status)).toEqual(['completed', 'completed', 'completed'])
    expect(done.emitted.at(-1)!.status).toBe('completed')
  })

  it('treats body polish as an in-flight chapter state that only a real failure marks failed', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    tracker.chapter(2, 'polish', { stepLabel: '第2章正文润色' })
    expect(emitted.at(-1)!.chapters.find(chapter => chapter.chapterNumber === 2)).toEqual({ chapterNumber: 2, status: 'polish', stepLabel: '第2章正文润色' })
    // A paused run is not a failure: the polishing chapter keeps its state.
    tracker.settle('awaiting_approval')
    expect(emitted.at(-1)!.chapters.find(chapter => chapter.chapterNumber === 2)).toMatchObject({ status: 'polish' })
    const failed = trackerOf()
    failed.tracker.start()
    failed.tracker.chapter(2, 'polish')
    failed.tracker.settle('failed')
    expect(failed.emitted.at(-1)!.chapters.find(chapter => chapter.chapterNumber === 2)).toEqual({ chapterNumber: 2, status: 'failed' })
  })

  it('carries the exact model a running step names and omits it when the step follows the session', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    tracker.beginStep({ id: 'attempt-model', label: '第2章正文', repairRound: 0, chapterNumber: 2, model: 'strong-body' })
    expect(emitted.at(-1)!.activeSteps).toEqual([{ label: '第2章正文', repairRound: 0, chapterNumber: 2, model: 'strong-body' }])
    tracker.beginStep({ id: 'attempt-inherit', label: '第2章评审', repairRound: 0 })
    expect(emitted.at(-1)!.activeSteps).toEqual([
      { label: '第2章正文', repairRound: 0, chapterNumber: 2, model: 'strong-body' },
      { label: '第2章评审', repairRound: 0 },
    ])
    expect(emitted.at(-1)!.activeSteps[1]).not.toHaveProperty('model')
    tracker.endStep('attempt-model')
    tracker.endStep('attempt-inherit')
    expect(emitted.at(-1)!.activeSteps).toEqual([])
  })

  it('never puts an undefined value in a snapshot and hands out independent copies', () => {
    const { tracker, emitted } = trackerOf()
    tracker.start()
    tracker.beginStep({ id: 'x', label: '设定', repairRound: 0 })
    for (const snapshot of emitted) {
      for (const value of Object.values(snapshot)) expect(value).not.toBeUndefined()
      for (const chapter of snapshot.chapters) for (const value of Object.values(chapter)) expect(value).not.toBeUndefined()
      for (const step of snapshot.activeSteps) for (const value of Object.values(step)) expect(value).not.toBeUndefined()
    }
    const first = tracker.snapshot()
    // The runtime array is a fresh copy; the declared type stays readonly for consumers.
    ;(first.completedPhases as unknown as string[]).push('settings')
    expect(tracker.snapshot().completedPhases).toEqual([])
  })
})

describe('a real writing run', () => {
  it('reports the exact model of each running stage through the owning call', { timeout: 120_000 }, async () => {
    // Research is off so the observed model belongs to a writing stage, and only the body names its own route.
    const fixture = await useWritingFixture({ executionLimits: { researchEnabled: false, writingModel: normalizeWritingModel({ body: { provider: 'stage-fixture', model: 'progress-body' } }) } })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, fromChapter: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    const steps = fixture.parent.session.ownEvents()
      .filter(event => (event.type as string) === RUN_PROGRESS_RECORD_TYPE)
      .flatMap(event => (event.data as { progress?: { activeSteps?: readonly { readonly label: string; readonly model?: string }[] } }).progress?.activeSteps ?? [])
    // The body step reported the exact configured model, and every other stage reported the model it really inherited.
    const bodySteps = steps.filter(step => step.label === '第1章正文')
    expect(bodySteps.length).toBeGreaterThan(0)
    expect(bodySteps.every(step => step.model === 'progress-body')).toBe(true)
    expect(steps.filter(step => step.label !== '第1章正文').every(step => step.model === 'inherited-model')).toBe(true)
  })

  it('reports its actual final progress through the owning call, recorded on the Session log', { timeout: 120_000 }, async () => {
    // Research is turned off so this progress case spends no budget on a research child.
    const fixture = await useWritingFixture({ executionLimits: { researchEnabled: false } })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, fromChapter: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    const projection = fixture.ctx.sessionProjections.snapshot(fixture.parent.session).values['story-stage-deliveries']
    const call = projection?.calls.find(item => item.callId === 'stage-fixture-1')
    expect(call?.progress).toMatchObject({
      runId: outcome.value.id, operation: 'write', status: 'completed', phase: 'completed',
      completedPhases: ['settings', 'book-outline', 'chapter-outline', 'body', 'archive'],
      targetChapters: [1], chapters: [{ chapterNumber: 1, status: 'completed' }], activeSteps: [],
    })
    expect(call?.progress?.updatedAtSeq).toBeGreaterThan(0)
    expect(parseStoryRunProgress(call?.progress)).toEqual(call?.progress)
    expect(fixture.parent.session.ownEvents().some(event => (event.type as string) === RUN_PROGRESS_RECORD_TYPE)).toBe(true)
  })
})
