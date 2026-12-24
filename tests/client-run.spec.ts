/** Live writing cards consume host projections while their owning Tool remains active. */
import { PartialArguments } from '@deepseek-ai/dsh-util-values'
import { isValidElement } from 'react'
import { expect, test, vi } from 'vitest'
import type { UseProjection } from '@deepseek-ai/dsh-api-session-controller/client'
import { StoryRun, type StoryRunProps } from '../src/client/StoryRun.tsx'
import { en, zh } from '../src/client/locales.ts'
import type { StoryRunProgress, StoryStageDeliveries } from '../src/stage-delivery.ts'

const runId = 'run_11111111-1111-4111-8111-111111111111'
const artifactA = 'artifact_22222222-2222-4222-8222-222222222222'
const artifactB = 'artifact_33333333-3333-4333-8333-333333333333'
const attemptId = 'attempt_44444444-4444-4444-8444-444444444444'
const first = { runId, source: { kind: 'artifact' as const, artifactId: artifactA }, path: '/workspace/.dsh-story/settings-v1.md', description: '雾港 · a1 设定 · v1', eventSeq: 12 }
const repaired = { runId, source: { kind: 'artifact' as const, artifactId: artifactB }, path: '/workspace/.dsh-story/settings-v2.md', description: '雾港 · a1 设定 · v2', eventSeq: 20 }
const rejected = { runId, source: { kind: 'rejected-output' as const, attemptId }, path: '/workspace/.dsh-story/rejected-output.md', description: 'a1 · Invalid structured output', eventSeq: 9 }
const projected: StoryStageDeliveries = { version: 1, calls: [{ callId: 'write-call', deliveries: [first] }] }
type ToolResult = Extract<StoryRunProps['block'], { kind: 'tool-result' }>
const noopDisclosure: StoryRunProps['useDisclosure'] = () => ({ expanded: false, setExpanded: () => {}, toggle: () => {} })

function translator(dictionary: Record<string, string>): StoryRunProps['t'] {
  return (key, params = {}) => {
    const value = dictionary[key]
    if (value === undefined) throw new Error(`Missing locale key: ${key}`)
    return value.replace(/\{([^}]+)\}/g, (_: string, name: string) => String(params[name]))
  }
}
function reader(value: unknown): UseProjection {
  return ((key: string, selector?: (value: unknown) => unknown) => {
    if (key !== 'story-stage-deliveries') throw new Error(`Unexpected projection ${key}`)
    return selector === undefined ? value : selector(value)
  }) as UseProjection
}
function fixture(value: unknown = projected): StoryRunProps & { openFile: ReturnType<typeof vi.fn<StoryRunProps['openFile']>> } {
  return { callId: 'write-call', toolName: 'story_write', phase: 'start',
    block: { phase: 'start', callId: 'write-call', name: 'story_write', argsRaw: '{}', args: PartialArguments.fromText('{}'), turn: 1, step: 1, time: 120, subCalls: [] },
    cwd: '/workspace', useDisclosure: noopDisclosure, openFile: vi.fn<StoryRunProps['openFile']>(), inspect: vi.fn(),
    loadImage: async () => { throw new Error('Writing cards have no image attachments') }, t: translator(zh), useProjection: reader(value) }
}
function settled(status: 'completed' | 'failed' | 'stopped' | 'interrupted'): ToolResult {
  return { kind: 'tool-result', seq: 30, time: 123, callId: 'write-call', name: 'story_write', args: PartialArguments.fromText('{}'), call: { name: 'story_write', argsRaw: '{}' }, callTime: 120,
    content: [{ type: 'text', text: JSON.stringify({ id: runId, status, error: status === 'failed' ? 'Generation failed' : null }) }], isError: false, subCalls: [] }
}
function nodes(node: unknown): { type: unknown; props: Record<string, unknown> }[] {
  if (Array.isArray(node)) return node.flatMap(nodes)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [{ type: node.type, props: node.props }, ...nodes(node.props.children)]
}
function fileButtons(node: unknown) { return nodes(node).filter(item => item.type === 'button' && item.props['data-open-stage'] === true) }
function click(node: { props: Record<string, unknown> } | undefined) {
  if (node === undefined || typeof node.props.onClick !== 'function') throw new Error('Missing stage-file action')
  node.props.onClick()
}

test('a running Tool gains separate exact version actions as its projection advances', () => {
  const props = fixture()
  const initial = StoryRun(props)
  expect(nodes(initial)[0]?.props['data-state']).toBe('running')
  expect(fileButtons(initial)).toHaveLength(1)
  expect(props.openFile).not.toHaveBeenCalled()
  const later = StoryRun({ ...props, useProjection: reader({ version: 1, calls: [{ callId: 'write-call', deliveries: [first, repaired] }] }) })
  const actions = fileButtons(later)
  expect(actions).toHaveLength(2)
  expect(nodes(later).filter(node => node.type === 'li').map(node => node.props['data-event-seq'])).toEqual([12, 20])
  click(actions[0])
  click(actions[1])
  expect(props.openFile.mock.calls).toEqual([[first.path], [repaired.path]])
})

test('only the actual owning Tool call receives its deliveries', () => {
  const props = fixture({ version: 1, calls: [{ callId: 'another-call', deliveries: [repaired] }, ...projected.calls] })
  const actions = fileButtons(StoryRun(props))
  expect(actions).toHaveLength(1)
  click(actions[0])
  expect(props.openFile).toHaveBeenCalledExactlyOnceWith(first.path)
})

test('rejected raw output remains distinct and readable beside later admitted artifacts', () => {
  const props = fixture({ version: 1, calls: [{ callId: 'write-call', deliveries: [rejected, first] }] })
  const view = StoryRun(props)
  expect(nodes(view).filter(node => node.type === 'li').map(node => node.props['data-source'])).toEqual(['artifact', 'rejected-output'])
  expect(nodes(view).some(node => node.props.children === zh['run.rejected-output'])).toBe(true)
  click(fileButtons(view)[1])
  expect(props.openFile).toHaveBeenCalledExactlyOnceWith(rejected.path)
})

test.each(['completed', 'failed', 'stopped', 'interrupted'] as const)('%s results retain every completed-stage file action', state => {
  const props = { ...fixture(), phase: 'result' as const, block: settled(state) }
  const view = StoryRun(props)
  expect(nodes(view)[0]?.props['data-state']).toBe(state)
  expect(fileButtons(view)).toHaveLength(1)
  expect(props.openFile).not.toHaveBeenCalled()
})

test('a transport failure and malformed final result retain already delivered files', () => {
  const completed = settled('completed')
  if (!('kind' in completed)) throw new Error('Fixture requires a settled result')
  for (const [block, state] of [
    [{ ...completed, isError: true, error: { name: 'Error', code: 'stage_failed' } }, 'failed'],
    [{ ...completed, content: [{ type: 'text' as const, text: '{' }] }, 'invalid-result'],
  ] as const) {
    const props = { ...fixture(), phase: 'result' as const, block }
    const view = StoryRun(props)
    expect(nodes(view)[0]?.props['data-state']).toBe(state)
    expect(fileButtons(view)).toHaveLength(1)
  }
})

test.each([undefined, { version: 1, calls: [] }, { version: 9, calls: [] }, { ...projected, calls: [{ callId: 'write-call', deliveries: [{ ...first, path: '' }] }] }])(
  'absent, empty and invalid projections never invent a file action: %j', projection => {
    const props = { ...fixture(), useProjection: reader(projection) }
    const view = StoryRun(props)
    expect(fileButtons(view)).toHaveLength(0)
    expect(props.openFile).not.toHaveBeenCalled()
    expect(nodes(view).filter(node => node.type === 'button').map(node => node.props.children)).toEqual([zh['card.inspect']])
  },
)

test('the reading archive is the primary action and final markdown stays grouped', () => {
  const archive = { runId, source: { kind: 'archive' as const, novelId: 'novel_55555555-5555-4555-8555-555555555555' }, path: '/workspace/.dsh-story/novel/青囊赘婿-生成档案.html', description: '【网页档案】《青囊赘婿》生成档案（推荐打开阅读）', eventSeq: 30 }
  const outline = { runId, source: { kind: 'artifact' as const, artifactId: artifactB }, path: '/workspace/.dsh-story/outline.md', description: '【全书大纲】全书大纲 · v2', eventSeq: 18 }
  const props = fixture({ version: 1, calls: [{ callId: 'write-call', deliveries: [rejected, first, outline, archive] }] })
  const view = StoryRun(props)
  const hero = nodes(view).find(node => node.props['data-open-archive'] === true)
  click(hero)
  expect(props.openFile).toHaveBeenCalledExactlyOnceWith(archive.path)
  expect(nodes(view).some(node => node.props.children === '《青囊赘婿》生成档案（网页版）')).toBe(true)
  expect(nodes(view).filter(node => node.props['data-category'] !== undefined).map(node => node.props['data-category'])).toEqual(['book-outline', 'other'])
  expect(nodes(view).some(node => node.type === 'summary' && node.props.children === zh['run.history'].replace('{count}', '1'))).toBe(true)
})

test('keeps every latest chapter body visible and folds only the superseded revision', () => {
  const body1 = { runId, source: { kind: 'artifact' as const, artifactId: artifactA }, path: '/workspace/.dsh-story/ch1-v1.md', description: '【正文】第 1 章正文 · v1', eventSeq: 4 }
  const body1Next = { runId, source: { kind: 'artifact' as const, artifactId: 'artifact_66666666-6666-4666-8666-666666666666' }, path: '/workspace/.dsh-story/ch1-v2.md', description: '【正文】第 1 章正文 · v2', eventSeq: 8 }
  const body2 = { runId, source: { kind: 'artifact' as const, artifactId: artifactB }, path: '/workspace/.dsh-story/ch2.md', description: '【正文】第 2 章正文 · v1', eventSeq: 12 }
  const props = fixture({ version: 1, calls: [{ callId: 'write-call', deliveries: [rejected, body1, body2, body1Next] }] })
  const view = StoryRun(props)
  const body = nodes(view).find(node => node.props['data-category'] === 'body')
  const visible = nodes(body?.props.children).filter(node => node.type === 'li').map(node => node.props['data-event-seq'])
  expect(visible).toEqual([8, 12])
  const folded = nodes(view).filter(node => node.type === 'li' && !visible.includes(node.props['data-event-seq']))
  expect(folded.map(node => node.props['data-event-seq'])).toEqual([4, 9])
  expect(folded.map(node => node.props['data-source'])).toEqual(['artifact', 'rejected-output'])
})

test('English card status and controls preserve recorded descriptions and need no inspect action', () => {
  const { inspect: _inspect, ...base } = fixture()
  const props = { ...base, t: translator(en), phase: 'result' as const, block: settled('completed') }
  const view = StoryRun(props)
  expect(nodes(view).some(node => node.props.children === en['run.state.completed'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === first.description)).toBe(true)
  expect(nodes(view).filter(node => node.type === 'button').map(node => node.props.children)).toEqual([en['card.open']])
})

type LiveProgress = Omit<StoryRunProgress, 'updatedAtSeq'>
/** Actual host progress of a running write, shaped exactly as the projection carries it. */
function progressFixture(overrides: Partial<LiveProgress> = {}): LiveProgress {
  return {
    runId, operation: 'write', status: 'running', phase: 'body',
    completedPhases: ['settings', 'book-outline', 'chapter-outline'], targetChapters: [1, 2, 3],
    chapters: [
      { chapterNumber: 1, status: 'completed' },
      { chapterNumber: 2, status: 'body', stepLabel: '第2章正文', repairRound: 2 },
      { chapterNumber: 3, status: 'pending' },
    ],
    activeSteps: [{ label: '第2章正文', repairRound: 2, chapterNumber: 2 }],
    ...overrides,
  }
}
/** @param progress - Host progress, or undefined for a projection written before progress existed. */
function withProgress(progress: LiveProgress | undefined, deliveries = [first]): StoryStageDeliveries {
  return { version: 1, calls: [{ callId: 'write-call', deliveries, ...(progress === undefined ? {} : { progress: { ...progress, updatedAtSeq: 30 } }) }] }
}
/** @param text - A locale template. @param params - Values the card fills in. @returns The rendered sentence. */
function copy(text: string, params: Record<string, string | number>): string {
  return text.replace(/\{([^}]+)\}/g, (_: string, name: string) => String(params[name]))
}

test('a running write shows the real scope, chapter ratio, milestone states, chapter chips and active step', () => {
  const view = StoryRun(fixture(withProgress(progressFixture())))
  expect(nodes(view).some(node => node.props['data-progress'] === 'true')).toBe(true)
  expect(nodes(view).some(node => node.props.children === copy(zh['run.progress.scope.write'], { from: 1, to: 3 }))).toBe(true)
  expect(nodes(view).some(node => node.props.children === copy(zh['run.progress.chapters'], { completed: 1, total: 3 }))).toBe(true)
  expect(nodes(view).some(node => node.props.children === zh['run.progress.status.running'])).toBe(true)
  expect(nodes(view).filter(node => node.props['data-phase'] !== undefined).map(node => [node.props['data-phase'], node.props['data-phase-state']]))
    .toEqual([['settings', 'done'], ['book-outline', 'done'], ['chapter-outline', 'done'], ['body', 'active']])
  expect(nodes(view).filter(node => node.props['data-chapter'] !== undefined).map(node => [node.props['data-chapter'], node.props['data-chapter-status']]))
    .toEqual([[1, 'completed'], [2, 'body'], [3, 'pending']])
  expect(nodes(view).some(node => node.props['data-repair-round'] === 2 && node.props.children === copy(zh['run.progress.repair'], { round: 2 }))).toBe(true)
  const active = nodes(view).find(node => node.props['data-progress-active'] === 'true')
  expect(nodes(active?.props.children).some(node => node.props['data-active-step'] === '第2章正文')).toBe(true)
  expect(fileButtons(view)).toHaveLength(1)
})

test('a running step shows the exact host model it names, and no badge when it follows the session', () => {
  const view = StoryRun(fixture(withProgress(progressFixture({
    activeSteps: [{ label: '第2章正文', repairRound: 0, chapterNumber: 2, model: 'strong-body' }],
  }))))
  const badge = nodes(view).find(node => node.props['data-step-model'] !== undefined)
  expect(badge?.type).toBe('code')
  expect(badge?.props['data-step-model']).toBe('strong-body')
  expect(badge?.props.children).toBe('strong-body')
  const step = nodes(view).find(node => node.props['data-active-step'] === '第2章正文')
  expect(nodes(step?.props.children).some(node => node.props['data-step-model'] === 'strong-body')).toBe(true)
  // A step that inherits the parent Agent names no model, so the card shows no badge and invents none.
  const inherited = StoryRun(fixture(withProgress(progressFixture())))
  expect(nodes(inherited).some(node => node.props['data-active-step'] === '第2章正文')).toBe(true)
  expect(nodes(inherited).filter(node => node.props['data-step-model'] !== undefined)).toHaveLength(0)
})

test('live progress renders before any stage document exists and invents no file action', () => {
  const props = fixture(withProgress(progressFixture(), []))
  const view = StoryRun(props)
  expect(nodes(view).some(node => node.props['data-progress'] === 'true')).toBe(true)
  expect(fileButtons(view)).toHaveLength(0)
  expect(nodes(view).some(node => node.props.children === zh['run.deliveries.empty'].replace('{count}', '0'))).toBe(true)
  expect(props.openFile).not.toHaveBeenCalled()
})

test('a failed run keeps its breakpoint step and marks the in-flight chapters failed', () => {
  const progress = progressFixture({
    status: 'failed', phase: 'continuity', activeSteps: [],
    chapters: [{ chapterNumber: 1, status: 'completed' }, { chapterNumber: 2, status: 'failed' }, { chapterNumber: 3, status: 'pending' }],
    failedStepLabel: '第2章连续性',
  })
  const view = StoryRun(fixture(withProgress(progress)))
  expect(nodes(view).some(node => node.props.children === zh['run.progress.status.failed'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === copy(zh['run.progress.failed-at'], { step: '第2章连续性' }))).toBe(true)
  expect(nodes(view).find(node => node.props['data-progress-active'] === 'true')?.props['data-progress-breakpoint']).toBe('failed')
  expect(nodes(view).filter(node => node.props['data-phase'] !== undefined).map(node => node.props['data-phase-state'])).toEqual(['done', 'done', 'done', 'failed'])
  expect(nodes(view).some(node => node.props['data-chapter-status'] === 'failed')).toBe(true)
})

test('a stopped run reports where it stopped and a settle without a step names no invented step', () => {
  const stopped = StoryRun(fixture(withProgress(progressFixture({ status: 'stopped', activeSteps: [], failedStepLabel: '全书大纲' }))))
  expect(nodes(stopped).some(node => node.props.children === copy(zh['run.progress.stopped-at'], { step: '全书大纲' }))).toBe(true)
  expect(nodes(stopped).find(node => node.props['data-progress-active'] === 'true')?.props['data-progress-breakpoint']).toBe('stopped')
  const unnamed = StoryRun(fixture(withProgress(progressFixture({ status: 'failed', activeSteps: [] }))))
  expect(nodes(unnamed).some(node => node.props.children === copy(zh['run.progress.failed-at'], { step: zh['run.progress.unknown-step'] }))).toBe(true)
})

test('a completed revision shows its own two milestones and completed chapters', () => {
  const progress: LiveProgress = {
    runId, operation: 'revise', status: 'completed', phase: 'completed',
    completedPhases: ['chapter-outline', 'archive'], targetChapters: [2],
    chapters: [{ chapterNumber: 2, status: 'completed' }], activeSteps: [],
  }
  const view = StoryRun(fixture(withProgress(progress)))
  expect(nodes(view).some(node => node.props.children === zh['run.progress.scope.revise'])).toBe(true)
  expect(nodes(view).filter(node => node.props['data-phase'] !== undefined).map(node => node.props['data-phase']))
    .toEqual(['chapter-outline', 'archive'])
  expect(nodes(view).filter(node => node.props['data-phase'] !== undefined).map(node => node.props['data-phase-state']))
    .toEqual(['done', 'done'])
  expect(nodes(view).some(node => node.props['data-phase'] === 'settings')).toBe(false)
})

function awaiting(checkpoint?: 'settings' | 'book-outline' | 'chapter-outline'): ToolResult {
  return {
    kind: 'tool-result', seq: 30, time: 123, callId: 'write-call', name: 'story_write', args: PartialArguments.fromText('{}'),
    call: { name: 'story_write', argsRaw: '{}' }, callTime: 120, isError: false, subCalls: [],
    content: [{ type: 'text', text: JSON.stringify({
      id: runId, status: 'awaiting_approval', error: null,
      ...(checkpoint === undefined ? {} : { awaitingApproval: { checkpoint, artifactIds: [artifactA], summary: '请确认', nextStepHint: '回复继续' } }),
    }) }],
  }
}

test.each([
  ['settings', 'run.state.awaiting_approval.settings', 'run.progress.status.awaiting_approval.settings', 'run.progress.awaiting-approval.settings'],
  ['book-outline', 'run.state.awaiting_approval.book-outline', 'run.progress.status.awaiting_approval.book-outline', 'run.progress.awaiting-approval.book-outline'],
  ['chapter-outline', 'run.state.awaiting_approval.chapter-outline', 'run.progress.status.awaiting_approval.chapter-outline', 'run.progress.awaiting-approval.chapter-outline'],
] as const)('a %s pause names that checkpoint instead of a generic outline wait', (checkpoint, stateKey, statusKey, hintKey) => {
  const progress = progressFixture({
    status: 'awaiting_approval', phase: checkpoint, activeSteps: [], completedPhases: checkpoint === 'settings' ? [] : ['settings'],
  })
  const props = { ...fixture(withProgress(progress)), phase: 'result' as const, block: awaiting(checkpoint) }
  const view = StoryRun(props)
  expect(nodes(view)[0]?.props['data-state']).toBe('awaiting_approval')
  const status = nodes(view).find(node => node.props.role === 'status' && node.props['data-approval-checkpoint'] === checkpoint)
  expect(status?.props.children).toBe(zh[stateKey])
  expect(nodes(view).some(node => node.props['data-progress-status'] === 'awaiting_approval' && node.props.children === zh[statusKey])).toBe(true)
  expect(nodes(view).some(node => node.props['data-progress-approval'] === 'true' && node.props.children === zh[hintKey])).toBe(true)
  expect(nodes(view).some(node => node.props.children === zh['run.progress.status.awaiting_approval'])).toBe(false)
  expect(nodes(view).some(node => node.props.children === zh['run.state.awaiting_approval'])).toBe(false)
})

test('a historical pause without a checkpoint keeps the generic outline copy', () => {
  const progress = progressFixture({ status: 'awaiting_approval', phase: 'body', activeSteps: [], completedPhases: ['settings', 'book-outline'] })
  const view = StoryRun({ ...fixture(withProgress(progress)), phase: 'result', block: awaiting() })
  expect(nodes(view).some(node => node.props['data-approval-checkpoint'] !== undefined)).toBe(false)
  expect(nodes(view).some(node => node.props.children === zh['run.state.awaiting_approval'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === zh['run.progress.status.awaiting_approval'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === zh['run.progress.awaiting-approval'])).toBe(true)
})

test('a live settings pause is inferred from the phase before the tool result arrives', () => {
  const progress = progressFixture({ status: 'awaiting_approval', phase: 'settings', activeSteps: [], completedPhases: [] })
  const view = StoryRun(fixture(withProgress(progress)))
  expect(nodes(view)[0]?.props['data-state']).toBe('running')
  expect(nodes(view).some(node => node.props['data-approval-checkpoint'] === 'settings' && node.props.children === zh['run.state.awaiting_approval.settings'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === zh['run.progress.status.awaiting_approval.settings'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === zh['run.progress.awaiting-approval.settings'])).toBe(true)
})

test('the settled checkpoint wins when live progress still names another phase', () => {
  const progress = progressFixture({ status: 'awaiting_approval', phase: 'book-outline', activeSteps: [], completedPhases: ['settings'] })
  const view = StoryRun({ ...fixture(withProgress(progress)), phase: 'result', block: awaiting('chapter-outline') })
  expect(nodes(view).filter(node => node.props['data-approval-checkpoint'] !== undefined).every(node => node.props['data-approval-checkpoint'] === 'chapter-outline')).toBe(true)
  expect(nodes(view).some(node => node.props.children === zh['run.progress.status.awaiting_approval.chapter-outline'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === en['run.progress.awaiting-approval.book-outline'])).toBe(false)
})

test('English approval copy names the book-outline checkpoint', () => {
  const progress = progressFixture({ status: 'awaiting_approval', phase: 'book-outline', activeSteps: [], completedPhases: ['settings'] })
  const view = StoryRun({ ...fixture(withProgress(progress)), t: translator(en), phase: 'result', block: awaiting('book-outline') })
  expect(nodes(view).some(node => node.props.children === en['run.state.awaiting_approval.book-outline'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === en['run.progress.status.awaiting_approval.book-outline'])).toBe(true)
  expect(nodes(view).some(node => node.props.children === en['run.progress.awaiting-approval.book-outline'])).toBe(true)
})

test('a projection without progress renders exactly the earlier card and English progress copy is complete', () => {
  const withoutProgress = StoryRun(fixture(withProgress(undefined)))
  expect(nodes(withoutProgress).some(node => node.props['data-progress'] === 'true')).toBe(false)
  expect(fileButtons(withoutProgress)).toHaveLength(1)
  const english = StoryRun({ ...fixture(withProgress(progressFixture({ status: 'completed', phase: 'completed', activeSteps: [] }))), t: translator(en), phase: 'result', block: settled('completed') })
  expect(nodes(english).some(node => node.props.children === copy(en['run.progress.chapters'], { completed: 1, total: 3 }))).toBe(true)
  expect(nodes(english).some(node => node.props.children === en['run.progress.status.completed'])).toBe(true)
  expect(nodes(english).some(node => node.props.children === copy(en['run.progress.scope.write'], { from: 1, to: 3 }))).toBe(true)
})
