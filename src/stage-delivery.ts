/** Browser-safe whole-value projection for completed writing-stage deliveries and live run progress. */
import type {} from '@deepseek-ai/dsh-session-projection/types'

/** An admitted immutable artifact or a raw output rejected by stage admission. */
export type StoryStageDeliverySource =
  | { readonly kind: 'artifact'; readonly artifactId: string }
  | { readonly kind: 'rejected-output'; readonly attemptId: string }
  | { readonly kind: 'archive'; readonly novelId: string }

/** One native file delivery, with its original complete document path. */
export interface StoryStageDelivery {
  readonly runId: string
  readonly source: StoryStageDeliverySource
  readonly path: string
  readonly description: string
  readonly eventSeq: number
}

/** The run-wide phase the host is working on. `continuity` is the per-chapter continuity stage inside the body phase. */
export type StoryRunPhase = 'settings' | 'book-outline' | 'chapter-outline' | 'body' | 'continuity' | 'archive' | 'completed'
/** What the author asked the run to do. */
export type StoryRunOperation = 'write' | 'update' | 'revise'
/** Lifecycle of the run itself. `awaiting_approval` is a clean pause after an outline review, not a failure. */
export type StoryRunProgressStatus = 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'stopped'
/** How far one requested chapter has been adopted. `polish` is the optional body-polish stage between body and continuity. */
export type StoryRunChapterStatus = 'pending' | 'outline' | 'body' | 'polish' | 'continuity' | 'completed' | 'failed'

/** One requested chapter and the last adopted step of its pipeline. */
export interface StoryRunChapterProgress {
  readonly chapterNumber: number
  readonly status: StoryRunChapterStatus
  /** The exact host step label while that chapter owns a running stage. */
  readonly stepLabel?: string
  /** The real repair round that chapter is on, omitted when no repair round applies. */
  readonly repairRound?: number
}

/** One stage the host is executing right now, labelled by the same formatter the subagent drawer uses. */
export interface StoryRunActiveStep {
  readonly label: string
  /** Zero for a first attempt, a positive repair round for a return. */
  readonly repairRound: number
  readonly chapterNumber?: number
  /**
   * The exact host model this step is running on, when the stage names one.
   * Absent when the step follows the parent Agent, whose model the card does not resolve.
   */
  readonly model?: string
}

/**
 * Host-owned live progress of one writing run. Every value is written by `WritingRunner` from actual state
 * transitions: nothing here is estimated, extrapolated, percentaged or counted down.
 */
export interface StoryRunProgress {
  readonly runId: string
  readonly operation: StoryRunOperation
  readonly status: StoryRunProgressStatus
  readonly phase: StoryRunPhase
  readonly completedPhases: readonly StoryRunPhase[]
  readonly targetChapters: readonly number[]
  readonly chapters: readonly StoryRunChapterProgress[]
  readonly activeSteps: readonly StoryRunActiveStep[]
  /** The step that was running when the run failed or was stopped. */
  readonly failedStepLabel?: string
  /** Session sequence of the record that produced this value. */
  readonly updatedAtSeq: number
}

/** One owning Tool call, its accumulated deliveries, and, for a live run, its host progress. */
export interface StoryStageDeliveryCall {
  readonly callId: string
  readonly deliveries: readonly StoryStageDelivery[]
  readonly progress?: StoryRunProgress
}

/** Deliveries grouped by the actual Story tool call that owns their card. */
export interface StoryStageDeliveries {
  readonly version: 1
  readonly calls: readonly StoryStageDeliveryCall[]
}

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    'story-stage-deliveries': StoryStageDeliveries
  }
  interface SessionProjectionStateMap {
    'story-stage-deliveries': StoryStageDeliveries
  }
}

function record(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}
/**
 * Check an object whose optional keys may be absent but whose unknown keys are still refused.
 * @param value - Untrusted value.
 * @param required - Keys that must be present.
 * @param optional - Keys that may be present.
 * @returns Whether every present key is known and every required key is present.
 */
function recordWith(value: unknown, required: readonly string[], optional: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const keys = Object.keys(value)
  return required.every(key => keys.includes(key)) && keys.every(key => required.includes(key) || optional.includes(key))
}
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
/** @param values - The admitted members. @param value - Untrusted value. @returns Whether the value is one member. */
function member<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}
/** @param value - Untrusted value. @returns Whether the value is one positive safe integer. */
function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}
/** @param value - Untrusted value. @returns A number that is a non-negative safe integer. */
function nonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/** Browser-safe copy of the novel identity grammar: new ids are eight hex characters, stored UUID ids stay readable. */
function novelId(value: unknown): value is string {
  return typeof value === 'string' && /^novel_(?:[0-9a-f]{8}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(value)
}
function source(value: unknown): value is StoryStageDeliverySource {
  return (record(value, ['kind', 'artifactId']) && value.kind === 'artifact' && text(value.artifactId))
    || (record(value, ['kind', 'attemptId']) && value.kind === 'rejected-output' && text(value.attemptId))
    || (record(value, ['kind', 'novelId']) && value.kind === 'archive' && novelId(value.novelId))
}
function delivery(value: unknown): value is StoryStageDelivery {
  return record(value, ['runId', 'source', 'path', 'description', 'eventSeq'])
    && text(value.runId) && source(value.source) && text(value.path) && text(value.description)
    && typeof value.eventSeq === 'number' && Number.isSafeInteger(value.eventSeq) && value.eventSeq >= 0
}

const PHASES: readonly StoryRunPhase[] = ['settings', 'book-outline', 'chapter-outline', 'body', 'continuity', 'archive', 'completed']
const OPERATIONS: readonly StoryRunOperation[] = ['write', 'update', 'revise']
const STATUSES: readonly StoryRunProgressStatus[] = ['running', 'awaiting_approval', 'completed', 'failed', 'stopped']
const CHAPTER_STATUSES: readonly StoryRunChapterStatus[] = ['pending', 'outline', 'body', 'polish', 'continuity', 'completed', 'failed']

/** @param value - Untrusted phase list. @returns Each supported phase once, or undefined for a malformed list. */
function phases(value: unknown): readonly StoryRunPhase[] | undefined {
  if (!Array.isArray(value)) return undefined
  const found: StoryRunPhase[] = []
  for (const item of value as unknown[]) {
    if (!member(PHASES, item) || found.includes(item)) return undefined
    found.push(item)
  }
  return found
}
/** @param value - Untrusted chapter list. @returns Each positive chapter number once, or undefined for a malformed list. */
function chapterNumbers(value: unknown): readonly number[] | undefined {
  if (!Array.isArray(value)) return undefined
  const found: number[] = []
  for (const item of value as unknown[]) {
    if (!positiveInteger(item) || found.includes(item)) return undefined
    found.push(item)
  }
  return found
}
/** @param value - Untrusted chapter progress rows. @returns Validated immutable rows, or undefined when one is malformed. */
function chapterProgress(value: unknown): readonly StoryRunChapterProgress[] | undefined {
  if (!Array.isArray(value)) return undefined
  const found: StoryRunChapterProgress[] = []
  for (const item of value as unknown[]) {
    if (!recordWith(item, ['chapterNumber', 'status'], ['stepLabel', 'repairRound'])) return undefined
    if (!positiveInteger(item.chapterNumber) || !member(CHAPTER_STATUSES, item.status)) return undefined
    if (found.some(row => row.chapterNumber === item.chapterNumber)) return undefined
    const stepLabel = 'stepLabel' in item ? item.stepLabel : undefined
    const repairRound = 'repairRound' in item ? item.repairRound : undefined
    if (stepLabel !== undefined && !text(stepLabel)) return undefined
    if (repairRound !== undefined && !positiveInteger(repairRound)) return undefined
    found.push({
      chapterNumber: item.chapterNumber,
      status: item.status,
      ...(stepLabel === undefined ? {} : { stepLabel }),
      ...(repairRound === undefined ? {} : { repairRound }),
    })
  }
  return found
}
/** @param value - Untrusted active-step rows. @returns Validated immutable rows, or undefined when one is malformed. */
function activeSteps(value: unknown): readonly StoryRunActiveStep[] | undefined {
  if (!Array.isArray(value)) return undefined
  const found: StoryRunActiveStep[] = []
  for (const item of value as unknown[]) {
    if (!recordWith(item, ['label', 'repairRound'], ['chapterNumber', 'model'])) return undefined
    if (!text(item.label) || !nonNegativeInteger(item.repairRound)) return undefined
    const chapterNumber = 'chapterNumber' in item ? item.chapterNumber : undefined
    if (chapterNumber !== undefined && !positiveInteger(chapterNumber)) return undefined
    // The model is present only for a stage that names its own host route; a present blank value is malformed.
    const model = 'model' in item ? item.model : undefined
    if (model !== undefined && !text(model)) return undefined
    found.push({
      label: item.label,
      repairRound: item.repairRound,
      ...(chapterNumber === undefined ? {} : { chapterNumber }),
      ...(model === undefined ? {} : { model }),
    })
  }
  return found
}

/**
 * Validate one complete live-progress value without repairing it.
 * @param value - Untrusted progress received from the Client wire or a plugin record.
 * @returns The supported progress value, or undefined when any key or value is malformed.
 */
export function parseStoryRunProgress(value: unknown): StoryRunProgress | undefined {
  if (!recordWith(value, ['runId', 'operation', 'status', 'phase', 'completedPhases', 'targetChapters', 'chapters', 'activeSteps', 'updatedAtSeq'], ['failedStepLabel'])) return undefined
  if (!text(value.runId) || !member(OPERATIONS, value.operation) || !member(STATUSES, value.status) || !member(PHASES, value.phase)) return undefined
  if (!nonNegativeInteger(value.updatedAtSeq)) return undefined
  const completedPhases = phases(value.completedPhases)
  const targetChapters = chapterNumbers(value.targetChapters)
  const chapters = chapterProgress(value.chapters)
  const steps = activeSteps(value.activeSteps)
  if (completedPhases === undefined || targetChapters === undefined || chapters === undefined || steps === undefined) return undefined
  const failedStepLabel = 'failedStepLabel' in value ? value.failedStepLabel : undefined
  if (failedStepLabel !== undefined && !text(failedStepLabel)) return undefined
  return {
    runId: value.runId, operation: value.operation, status: value.status, phase: value.phase,
    completedPhases, targetChapters, chapters, activeSteps: steps,
    ...(failedStepLabel === undefined ? {} : { failedStepLabel }),
    updatedAtSeq: value.updatedAtSeq,
  }
}

/**
 * Validate a complete wire value without dropping rows or rewriting version paths.
 * A call may carry live progress; a projection written before progress existed omits it.
 * @param value - Untrusted Session projection received by the Client.
 * @returns The supported projection, or undefined when any required field is malformed.
 */
export function parseStoryStageDeliveries(value: unknown): StoryStageDeliveries | undefined {
  if (!record(value, ['version', 'calls']) || value.version !== 1 || !Array.isArray(value.calls)) return undefined
  const calls: StoryStageDeliveryCall[] = []
  for (const item of value.calls as unknown[]) {
    if (!recordWith(item, ['callId', 'deliveries'], ['progress']) || !text(item.callId) || !Array.isArray(item.deliveries)) return undefined
    if (calls.some(call => call.callId === item.callId)) return undefined
    const deliveries: StoryStageDelivery[] = []
    for (const entry of item.deliveries as unknown[]) {
      if (!delivery(entry)) return undefined
      deliveries.push(entry)
    }
    const progress = 'progress' in item ? parseStoryRunProgress(item.progress) : undefined
    if ('progress' in item && progress === undefined) return undefined
    calls.push({ callId: item.callId, deliveries, ...(progress === undefined ? {} : { progress }) })
  }
  return { version: 1, calls }
}
