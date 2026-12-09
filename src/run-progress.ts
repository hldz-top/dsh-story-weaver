/**
 * Host-owned live progress for one writing run.
 *
 * Everything published here comes from an actual runner state transition: the phases `WritingRunner` enters, the stage
 * keys it hands to `formatStageLabel`, the repair round the key and the in-capture retry really carry, and each chapter
 * the host applies. Nothing is estimated, extrapolated, converted to a percentage or counted down, so a stalled run
 * simply stops moving instead of inventing a completion.
 */
import type { StoryRunActiveStep, StoryRunChapterProgress, StoryRunChapterStatus, StoryRunOperation, StoryRunPhase, StoryRunProgress, StoryRunProgressStatus } from './stage-delivery.ts'

/** One tracked value before the owning Session stamps its sequence; the emission shape of {@link RunProgressTracker}. */
export type RunProgressSnapshot = Omit<StoryRunProgress, 'updatedAtSeq'>

/** One requested chapter and the state the manuscript already gives it when the run starts. */
export interface RunProgressChapterSeed {
  readonly chapterNumber: number
  readonly status: StoryRunChapterStatus
}

/** The immutable starting facts of one run. */
export interface RunProgressSeed {
  readonly runId: string
  readonly operation: StoryRunOperation
  readonly targetChapters: readonly number[]
  readonly chapters: readonly RunProgressChapterSeed[]
}

/** One chapter while the tracker owns it. Optional fields are absent, never undefined. */
interface ChapterState {
  readonly status: StoryRunChapterStatus
  readonly stepLabel?: string
  readonly repairRound?: number
}

/**
 * The real repair round a durable stage key already names, independent of this call's own retries.
 * Recognised shapes: `…/repair/<n>` (a settings or outline repair round), `…/candidate/<n>` (an alternative candidate,
 * whose index reaches 1 on the first regeneration), `settings/collection/<n>/…` (the per-dimension settings rounds), and
 * the character-card patch (`/card/`) or evidence citation repair (`/citations`), each of which spends one repair round.
 * A version-10/19 body patch key (`…/patch`) and every first request report zero.
 * @param key - The durable stage key, with or without a `revision/<id>/` prefix.
 * @returns The highest repair round the key itself states, never negative.
 */
export function keyRepairRound(key: string): number {
  const repair = /\/(?:repair|candidate)\/([1-9][0-9]*)(?:\/|$)/u.exec(key)
  if (repair !== null) return Number(repair[1])
  const collection = /^settings\/collection\/([1-9][0-9]*)(?:\/|$)/u.exec(key)
  if (collection !== null) return Number(collection[1])
  if (/\/citations?(?:\/|$)/u.test(key) || key.includes('/card/')) return 1
  return 0
}

/**
 * The chapter a durable stage key names, if any.
 * @param key - For example `body/3/candidate/1`, `revision/<artifactId>/chapter-outline/2` or `settings/batch/a1/draft`.
 * @returns That chapter number, or undefined for a run-wide stage.
 */
export function chapterNumberOfStageKey(key: string): number | undefined {
  const matched = /(?:^|\/)(?:body|polish|chapter-outline|continuity|continuity-snapshot)\/([0-9]+)(?:\/|$)/u.exec(key)
  if (matched === null) return undefined
  const chapter = Number(matched[1])
  return Number.isSafeInteger(chapter) && chapter > 0 ? chapter : undefined
}

/**
 * Accumulate one run's live progress and emit an immutable snapshot on every real transition.
 * The tracker keeps the last emitted facts itself, so a settlement can report the step that was running when the run
 * failed even though that step is no longer active.
 */
export class RunProgressTracker {
  private status: StoryRunProgressStatus = 'running'
  private phase: StoryRunPhase
  private readonly completedPhases: StoryRunPhase[] = []
  private readonly targetChapters: readonly number[]
  private readonly chapters = new Map<number, ChapterState>()
  private readonly activeSteps = new Map<string, StoryRunActiveStep>()
  private failedStepLabel: string | undefined

  /**
   * @param seed - Immutable starting facts of the run.
   * @param emit - Receives every snapshot, in transition order. The owner stamps the Session sequence.
   */
  constructor(private readonly seed: RunProgressSeed, private readonly emit: (progress: RunProgressSnapshot) => void) {
    // A revision run has no chapter plan; the union carries no dedicated revision phase, so it reports the
    // chapter-outline phase, which the card labels "定向修订" from its operation.
    this.phase = seed.operation === 'revise' ? 'chapter-outline' : 'settings'
    this.targetChapters = [...seed.targetChapters]
    for (const chapter of seed.chapters) this.chapters.set(chapter.chapterNumber, { status: chapter.status })
  }

  /** Emit the starting snapshot. */
  start(): void { this.emit(this.snapshot()) }

  /**
   * Enter a phase. Repeated calls with the same phase emit nothing.
   * @param phase - The phase the runner just entered.
   */
  setPhase(phase: StoryRunPhase): void {
    if (this.phase === phase) return
    this.phase = phase
    this.emit(this.snapshot())
  }

  /**
   * Record one milestone as finished. A repeated call emits nothing.
   * @param phase - A finished phase; `completed` itself is never a milestone.
   */
  completePhase(phase: StoryRunPhase): void {
    if (this.completedPhases.includes(phase)) return
    this.completedPhases.push(phase)
    this.emit(this.snapshot())
  }

  /**
   * Report one chapter's adopted state.
   * @param chapterNumber - The chapter whose pipeline moved.
   * @param status - Its new state.
   * @param detail - The running step label and the real repair round, when the chapter owns one.
   */
  chapter(chapterNumber: number, status: StoryRunChapterStatus, detail: { readonly stepLabel?: string; readonly repairRound?: number } = {}): void {
    const previous = this.chapters.get(chapterNumber)
    // A new stage label replaces the old one; a status change with no label clears it. A real repair round is kept,
    // because a finished chapter still tells the reader how many returns it took.
    const stepLabel = detail.stepLabel
    const repairRound = detail.repairRound !== undefined && detail.repairRound > 0 ? detail.repairRound : previous?.repairRound
    if (previous !== undefined && previous.status === status && previous.stepLabel === stepLabel && previous.repairRound === repairRound) return
    this.chapters.set(chapterNumber, { status, ...(stepLabel === undefined ? {} : { stepLabel }), ...(repairRound === undefined ? {} : { repairRound }) })
    this.emit(this.snapshot())
  }

  /**
   * Report one stage as running. A new step clears the previous breakpoint label, because the run moved on.
   * @param step - The attempt id, its formatted label, the real repair round, the chapter when the key names one,
   * and the exact host model the step runs on when the stage names a route.
   */
  beginStep(step: { readonly id: string; readonly label: string; readonly repairRound: number; readonly chapterNumber?: number; readonly model?: string }): void {
    this.failedStepLabel = undefined
    this.activeSteps.set(step.id, {
      label: step.label, repairRound: Math.max(0, step.repairRound),
      ...(step.chapterNumber === undefined ? {} : { chapterNumber: step.chapterNumber }),
      ...(step.model === undefined ? {} : { model: step.model }),
    })
    // A chapter whose own stage just started shows that exact host label.
    if (step.chapterNumber !== undefined && this.chapters.has(step.chapterNumber)) {
      const current = this.chapters.get(step.chapterNumber)
      if (current !== undefined) this.chapters.set(step.chapterNumber, { status: current.status, stepLabel: step.label, ...(step.repairRound <= 0 ? {} : { repairRound: step.repairRound }) })
    }
    this.emit(this.snapshot())
  }

  /**
   * Report one stage as finished normally.
   * @param id - The attempt id passed to {@link beginStep}.
   */
  endStep(id: string): void {
    const step = this.activeSteps.get(id)
    if (step === undefined) return
    this.activeSteps.delete(id)
    if (step.chapterNumber !== undefined) {
      const current = this.chapters.get(step.chapterNumber)
      if (current !== undefined) this.chapters.set(step.chapterNumber, { status: current.status, ...(current.repairRound === undefined ? {} : { repairRound: current.repairRound }) })
    }
    this.emit(this.snapshot())
  }

  /**
   * Report one stage as failed. Its label becomes the breakpoint a failed or stopped settlement shows.
   * @param id - The attempt id passed to {@link beginStep}.
   */
  failStep(id: string): void {
    const step = this.activeSteps.get(id)
    if (step === undefined) return
    this.failedStepLabel = step.label
    this.activeSteps.delete(id)
    if (step.chapterNumber !== undefined) {
      const current = this.chapters.get(step.chapterNumber)
      if (current !== undefined) this.chapters.set(step.chapterNumber, { status: current.status, ...(current.repairRound === undefined ? {} : { repairRound: current.repairRound }) })
    }
    this.emit(this.snapshot())
  }

  /**
   * Settle the run. A failing or stopped settlement marks every in-flight chapter failed and keeps the breakpoint label;
   * a completed settlement marks every requested chapter completed, because the host has just verified their application.
   * An `awaiting_approval` settlement is a clean pause: pending and already planned chapters keep their state, because
   * nothing failed, and only the active step list is cleared.
   * @param status - Terminal or paused status, never `running`.
   */
  settle(status: Exclude<StoryRunProgressStatus, 'running'>): void {
    this.status = status
    if (status === 'completed') for (const chapterNumber of this.chapters.keys()) this.chapters.set(chapterNumber, { status: 'completed' })
    else if (status !== 'awaiting_approval') for (const [chapterNumber, chapter] of this.chapters) {
      if (chapter.status === 'outline' || chapter.status === 'body' || chapter.status === 'polish' || chapter.status === 'continuity') this.chapters.set(chapterNumber, { status: 'failed' })
    }
    this.activeSteps.clear()
    this.emit(this.snapshot())
  }

  /** @returns An immutable copy of every tracked value, with optional keys omitted rather than set to undefined. */
  snapshot(): RunProgressSnapshot {
    const chapters: StoryRunChapterProgress[] = [...this.chapters.entries()]
      .sort(([left], [right]) => left - right)
      .map(([chapterNumber, chapter]) => ({
        chapterNumber, status: chapter.status,
        ...(chapter.stepLabel === undefined ? {} : { stepLabel: chapter.stepLabel }),
        ...(chapter.repairRound === undefined ? {} : { repairRound: chapter.repairRound }),
      }))
    return {
      runId: this.seed.runId, operation: this.seed.operation, status: this.status, phase: this.phase,
      completedPhases: [...this.completedPhases],
      targetChapters: [...this.targetChapters],
      chapters,
      activeSteps: [...this.activeSteps.values()].map(step => ({ ...step })),
      ...(this.failedStepLabel === undefined ? {} : { failedStepLabel: this.failedStepLabel }),
    }
  }
}
