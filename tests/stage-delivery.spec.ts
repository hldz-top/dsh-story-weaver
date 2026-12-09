import { expect, it } from 'vitest'
import { parseStoryStageDeliveries } from '../src/stage-delivery.ts'

const delivery = {
  runId: 'run_88888888-8888-4888-8888-888888888888',
  source: { kind: 'artifact', artifactId: '11111111-1111-4111-8111-111111111111' },
  path: '/workspace/.dsh-story/novel/version.md', description: 'Chapter 2 body · v3', eventSeq: 12,
}
const wire = { version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery] }] }

it('reads an archive delivery as its own source and refuses a malformed novel id', () => {
  const archive = { ...delivery, source: { kind: 'archive', novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc' }, description: '【网页档案】《青囊赘婿》生成档案（推荐打开阅读）' }
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [archive] }] })).toEqual({ version: 1, calls: [{ callId: 'writing-call', deliveries: [archive] }] })
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [{ ...archive, source: { kind: 'archive', novelId: '../novel' } }] }] })).toBeUndefined()
})

it('reads complete artifact and rejected-output deliveries without changing their paths or identities', () => {
  const value = { ...wire, calls: [{ callId: 'writing-call', deliveries: [delivery, {
    ...delivery, source: { kind: 'rejected-output', attemptId: 'attempt_22222222-2222-4222-8222-222222222222' },
    path: '/workspace/.dsh-story/rejected/raw.md', description: 'Rejected chapter body output', eventSeq: 15,
  }] }] }
  expect(parseStoryStageDeliveries(value)).toEqual(value)
  expect(parseStoryStageDeliveries({ version: 1, calls: [] })).toEqual({ version: 1, calls: [] })
})

it.each([
  { ...wire, version: 2 },
  { ...wire, calls: [wire.calls[0], wire.calls[0]] },
  { ...wire, unknown: true },
  { ...wire, calls: [{ callId: ' ', deliveries: [delivery] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, path: '' }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, description: '' }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, eventSeq: -1 }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, source: { kind: 'artifact' } }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, source: { kind: 'artifact', artifactId: 'id', attemptId: 'id' } }] }] },
])('refuses a malformed whole projection rather than omitting invalid deliveries: %j', value => {
  expect(parseStoryStageDeliveries(value)).toBeUndefined()
})

const progress = {
  runId: 'run_88888888-8888-4888-8888-888888888888',
  operation: 'write', status: 'running', phase: 'body',
  completedPhases: ['settings', 'book-outline', 'chapter-outline'],
  targetChapters: [1, 2],
  chapters: [{ chapterNumber: 1, status: 'completed' }, { chapterNumber: 2, status: 'body', stepLabel: '第2章正文', repairRound: 1 }],
  activeSteps: [{ label: '第2章正文', repairRound: 1, chapterNumber: 2, model: 'strong-body' }],
  updatedAtSeq: 12,
} as const

it('reads live progress on a delivery call and leaves a progress-free call unchanged', () => {
  const withProgress = { version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress }] }
  expect(parseStoryStageDeliveries(withProgress)).toEqual(withProgress)
  // A projection written before progress existed still parses to exactly itself.
  expect(parseStoryStageDeliveries(wire)).toEqual(wire)
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [], progress: { ...progress, failedStepLabel: '中断的一步' } }] }))
    .toEqual({ version: 1, calls: [{ callId: 'writing-call', deliveries: [], progress: { ...progress, failedStepLabel: '中断的一步' } }] })
})

it('reads body polish as a real chapter state on the wire', () => {
  const polishing = { ...progress, chapters: [{ chapterNumber: 1, status: 'completed' }, { chapterNumber: 2, status: 'polish', stepLabel: '第2章正文润色' }] }
  const value = { version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress: polishing }] }
  expect(parseStoryStageDeliveries(value)).toEqual(value)
  // An unknown chapter state is still refused as a whole value.
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress: { ...progress, chapters: [{ chapterNumber: 2, status: 'polishing' }] } }] })).toBeUndefined()
})

it('accepts a clean paused run as awaiting approval', () => {
  const paused = { ...progress, status: 'awaiting_approval', phase: 'book-outline', completedPhases: ['settings'], activeSteps: [] }
  const wirePaused = { version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress: paused }] }
  expect(parseStoryStageDeliveries(wirePaused)).toEqual(wirePaused)
})

it('keeps an active-step model only when the stage names a host route', () => {
  const named = parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress }] })
  expect(named?.calls[0]?.progress?.activeSteps).toEqual([{ label: '第2章正文', repairRound: 1, chapterNumber: 2, model: 'strong-body' }])
  // A stage that follows the parent Agent omits the key rather than carrying an empty or undefined model.
  const inherited = { ...progress, activeSteps: [{ label: '第2章正文', repairRound: 0 }] }
  const parsed = parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress: inherited }] })
  expect(parsed?.calls[0]?.progress?.activeSteps).toEqual([{ label: '第2章正文', repairRound: 0 }])
  expect(parsed?.calls[0]?.progress?.activeSteps[0]).not.toHaveProperty('model')
})

it.each([
  { ...progress, unknown: true },
  { ...progress, operation: 'rewrite' },
  { ...progress, status: 'interrupted' },
  { ...progress, phase: 'review' },
  { ...progress, completedPhases: ['settings', 'settings'] },
  { ...progress, completedPhases: ['settings', 'done'] },
  { ...progress, targetChapters: [1, 1] },
  { ...progress, targetChapters: [0] },
  { ...progress, chapters: [{ chapterNumber: 1, status: 'completed' }, { chapterNumber: 1, status: 'body' }] },
  { ...progress, chapters: [{ chapterNumber: 1, status: 'typing' }] },
  { ...progress, chapters: [{ chapterNumber: 1, status: 'outline', stepLabel: ' ' }] },
  { ...progress, chapters: [{ chapterNumber: 1, status: 'outline', repairRound: 0 }] },
  { ...progress, chapters: [{ chapterNumber: 1, status: 'outline', extra: true }] },
  { ...progress, activeSteps: [{ label: '', repairRound: 0 }] },
  { ...progress, activeSteps: [{ label: '设定', repairRound: -1 }] },
  { ...progress, activeSteps: [{ label: '设定' }] },
  { ...progress, activeSteps: [{ label: '设定', repairRound: 0, model: ' ' }] },
  { ...progress, activeSteps: [{ label: '设定', repairRound: 0, model: '' }] },
  { ...progress, activeSteps: [{ label: '设定', repairRound: 0, model: 7 }] },
  { ...progress, activeSteps: [{ label: '设定', repairRound: 0, model: 'strong-body', extra: true }] },
  { ...progress, failedStepLabel: '' },
  { ...progress, updatedAtSeq: -1 },
  { ...progress, updatedAtSeq: 1.5 },
])('refuses one malformed progress value instead of keeping the rest: %j', value => {
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress: value }] })).toBeUndefined()
})

it.each([
  { ...progress, updatedAtSeq: undefined },
  { ...progress, chapters: undefined },
  { ...progress, activeSteps: undefined },
])('refuses progress missing a required key: %j', value => {
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress: value }] })).toBeUndefined()
})

it.each([null, 'running', 7, []])('refuses a progress value that is not an object: %j', value => {
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery], progress: value }] })).toBeUndefined()
})

it('accepts an empty chapter and step scope, which a book-outline revision reports', () => {
  const empty = { runId: 'run_88888888-8888-4888-8888-888888888888', operation: 'revise', status: 'running', phase: 'chapter-outline',
    completedPhases: [], targetChapters: [], chapters: [], activeSteps: [], updatedAtSeq: 3 }
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [], progress: empty }] }))
    .toEqual({ version: 1, calls: [{ callId: 'writing-call', deliveries: [], progress: empty }] })
})
