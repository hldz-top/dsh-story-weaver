/** Stage files remain accessible in the owning writing Tool card while native work continues. */
import type { CSSProperties, ReactElement } from 'react'
import type { UseProjection } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ToolCallOwnerProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { APPROVAL_CHECKPOINT_VALUES, type ApprovalCheckpoint } from '../outline-pause.ts'
import {
  parseStoryStageDeliveries,
  type StoryRunChapterStatus,
  type StoryRunPhase,
  type StoryRunProgress,
  type StoryRunProgressStatus,
  type StoryStageDelivery,
} from '../stage-delivery.ts'
import { readStoryRunResult, type StoryRunResult } from './run-result.ts'
import type { NS, StoryPreviewKey } from './locales.ts'

/** Native Tool identity, Session projection subscription, file opener and localized controls. */
export type StoryRunProps = ToolCallOwnerProps & PropsLocale<typeof NS> & {
  readonly useProjection: UseProjection
}

const cardStyle: CSSProperties = {
  display: 'grid', gap: 8, padding: 12, borderRadius: 8,
  background: 'var(--dsw-alias-bg-layer-1)', fontSize: 13, minWidth: 0,
}
const secondaryStyle: CSSProperties = { color: 'var(--dsw-alias-label-secondary)', fontSize: 12 }
const actionStyle: CSSProperties = {
  border: 'none', padding: '4px 0', background: 'transparent', color: 'var(--dsw-alias-link)',
  font: 'inherit', cursor: 'pointer', textAlign: 'left', justifySelf: 'start',
}
const heroStyle: CSSProperties = {
  display: 'grid', gap: 4, padding: '10px 12px', borderRadius: 8, minWidth: 0,
  border: '1px solid var(--dsw-alias-link)',
}
const heroButtonStyle: CSSProperties = {
  ...actionStyle, justifySelf: 'start', padding: '6px 12px', borderRadius: 999, fontWeight: 600,
  border: '1px solid var(--dsw-alias-link)',
}
const groupStyle: CSSProperties = { display: 'grid', gap: 8, margin: 0, padding: 0, listStyle: 'none' }

/** Native DSH surface tokens, with a fallback layer so the panel still reads in either theme. */
const progressStyle: CSSProperties = {
  display: 'grid', gap: 8, padding: '10px 12px', borderRadius: 8, minWidth: 0,
  background: 'var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1))',
  border: '1px solid var(--dsw-alias-border-primary, var(--dsw-alias-link))',
  color: 'var(--dsw-alias-label-primary)',
}
const successTone = 'var(--dsw-alias-label-success, var(--dsw-alias-success, #1a7f37))'
const dangerTone = 'var(--dsw-alias-label-danger, var(--dsw-alias-danger, #b42318))'
const progressRowStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, minWidth: 0 }
const chipRowStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, minWidth: 0 }
const repairBadgeStyle: CSSProperties = {
  marginInlineStart: 6, padding: '0 6px', borderRadius: 999, fontSize: 11, fontWeight: 600,
  color: 'var(--dsw-alias-label-secondary)', border: '1px solid var(--dsw-alias-border-primary, var(--dsw-alias-link))',
}
/** The exact host model a running step names, shown beside its label so a custom route is visible in real time. */
const modelBadgeStyle: CSSProperties = {
  marginInlineStart: 6, padding: '0 6px', borderRadius: 4, fontSize: 11,
  fontFamily: 'var(--dsw-alias-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
  color: 'var(--dsw-alias-label-secondary)', border: '1px solid var(--dsw-alias-border-primary, var(--dsw-alias-link))',
}

/** One milestone the stepper shows. A revision run has no chapter plan, so its first milestone is the revision itself. */
interface ProgressMilestone { readonly phase: StoryRunPhase; readonly label: StoryPreviewKey }
const WRITE_MILESTONES: readonly ProgressMilestone[] = [
  { phase: 'settings', label: 'run.progress.phase.settings' },
  { phase: 'book-outline', label: 'run.progress.phase.book-outline' },
  { phase: 'chapter-outline', label: 'run.progress.phase.chapter-outline' },
  { phase: 'body', label: 'run.progress.phase.body' },
]
const REVISE_MILESTONES: readonly ProgressMilestone[] = [
  { phase: 'chapter-outline', label: 'run.progress.phase.revise' },
  { phase: 'archive', label: 'run.progress.phase.archive' },
]
const PHASE_ICON: Readonly<Record<ProgressPhaseState, string>> = { done: '✓', active: '●', failed: '!', pending: '○' }
const CHAPTER_ICON: Readonly<Record<StoryRunChapterStatus, string>> = {
  pending: '○', outline: '◔', body: '◑', polish: '◐', continuity: '◕', completed: '✓', failed: '!',
}
const STATUS_LABEL: Readonly<Record<StoryRunProgressStatus, StoryPreviewKey>> = {
  running: 'run.progress.status.running', awaiting_approval: 'run.progress.status.awaiting_approval',
  completed: 'run.progress.status.completed', failed: 'run.progress.status.failed', stopped: 'run.progress.status.stopped',
}
const APPROVAL_STATE: Readonly<Record<ApprovalCheckpoint, StoryPreviewKey>> = {
  settings: 'run.state.awaiting_approval.settings',
  'book-outline': 'run.state.awaiting_approval.book-outline',
  'chapter-outline': 'run.state.awaiting_approval.chapter-outline',
}
const APPROVAL_STATUS: Readonly<Record<ApprovalCheckpoint, StoryPreviewKey>> = {
  settings: 'run.progress.status.awaiting_approval.settings',
  'book-outline': 'run.progress.status.awaiting_approval.book-outline',
  'chapter-outline': 'run.progress.status.awaiting_approval.chapter-outline',
}
const APPROVAL_HINT: Readonly<Record<ApprovalCheckpoint, StoryPreviewKey>> = {
  settings: 'run.progress.awaiting-approval.settings',
  'book-outline': 'run.progress.awaiting-approval.book-outline',
  'chapter-outline': 'run.progress.awaiting-approval.chapter-outline',
}
type ProgressPhaseState = 'done' | 'active' | 'failed' | 'pending'

type DeliveryCategory = 'settings' | 'book-outline' | 'chapter-outline' | 'body' | 'other'
const categoryOrder: readonly DeliveryCategory[] = ['settings', 'book-outline', 'chapter-outline', 'body', 'other']

function sourceKey(delivery: StoryStageDelivery): string {
  if (delivery.source.kind === 'artifact') return delivery.source.artifactId
  if (delivery.source.kind === 'rejected-output') return delivery.source.attemptId
  return delivery.source.novelId
}

function categoryOf(description: string): DeliveryCategory {
  if (description.startsWith('【设定】') || description.startsWith('Settings collection')) return 'settings'
  if (description.startsWith('【全书大纲】') || description.startsWith('Book outline')) return 'book-outline'
  if (description.startsWith('【章纲】') || /^Chapter \d+ outline/u.test(description)) return 'chapter-outline'
  if (description.startsWith('【正文】') || /^Chapter \d+ body/u.test(description)) return 'body'
  return 'other'
}

function archiveTitle(description: string): string | undefined {
  return /《([^》]+)》/u.exec(description)?.[1]
}

function chapterNumberOf(description: string): number | undefined {
  const chinese = /第\s*(\d+)\s*章/u.exec(description)
  const english = /Chapter\s+(\d+)/iu.exec(description)
  const raw = chinese?.[1] ?? english?.[1]
  if (raw === undefined) return undefined
  const chapter = Number(raw)
  return Number.isSafeInteger(chapter) && chapter > 0 ? chapter : undefined
}

/** One adopted document. Chapter prose and outlines stay distinct per chapter, not per broad category. */
function slotOf(delivery: StoryStageDelivery): string {
  const category = categoryOf(delivery.description)
  if (category === 'settings' || category === 'book-outline') return category
  if (category === 'chapter-outline' || category === 'body') {
    const chapter = chapterNumberOf(delivery.description)
    return chapter === undefined ? `${category}:${sourceKey(delivery)}` : `${category}:${chapter}`
  }
  return `other:${sourceKey(delivery)}`
}

function slotRank(delivery: StoryStageDelivery): number {
  const chapter = /:(\d+)$/u.exec(slotOf(delivery))?.[1]
  return chapter === undefined ? Number.MAX_SAFE_INTEGER : Number(chapter)
}

function shortPath(path: string): string {
  const parts = path.split(/[/\\]/u).filter(part => part.length > 0)
  return parts.slice(-2).join('/')
}

function latestOf(deliveries: readonly StoryStageDelivery[]): StoryStageDelivery | undefined {
  return deliveries.reduce<StoryStageDelivery | undefined>((best, item) => best === undefined || item.eventSeq >= best.eventSeq ? item : best, undefined)
}

/** @param progress - Live host progress. @returns The milestones that operation shows. */
function milestonesOf(progress: StoryRunProgress): readonly ProgressMilestone[] {
  return progress.operation === 'revise' ? REVISE_MILESTONES : WRITE_MILESTONES
}

/**
 * The milestone the run is working on, derived only from the reported phase.
 * `continuity` belongs to the body milestone, and `archive`/`completed` sit past the last chapter milestone.
 */
function activeMilestone(progress: StoryRunProgress): number {
  if (progress.operation === 'revise') return progress.phase === 'archive' || progress.phase === 'completed' ? REVISE_MILESTONES.length : 0
  switch (progress.phase) {
    case 'settings': return 0
    case 'book-outline': return 1
    case 'chapter-outline': return 2
    case 'body':
    case 'continuity': return 3
    case 'archive':
    case 'completed': return WRITE_MILESTONES.length
  }
}

/** @param progress - Live host progress. @param milestone - The milestone to classify. @param index - Its position. @returns Its icon state. */
function phaseState(progress: StoryRunProgress, milestone: ProgressMilestone, index: number): ProgressPhaseState {
  if (progress.completedPhases.includes(milestone.phase) || index < activeMilestone(progress)) return 'done'
  if (index !== activeMilestone(progress)) return 'pending'
  return progress.status === 'failed' || progress.status === 'stopped' ? 'failed' : 'active'
}

/** @param status - One chapter state. @returns The sub-stage label the chip shows, or undefined for a resting state. */
function chapterStageLabel(status: StoryRunChapterStatus): StoryPreviewKey | undefined {
  if (status === 'outline') return 'run.progress.chapter.outline'
  if (status === 'body') return 'run.progress.chapter.body'
  if (status === 'polish') return 'run.progress.chapter.polish'
  if (status === 'continuity') return 'run.progress.chapter.continuity'
  return undefined
}

/**
 * @param status - The run status.
 * @returns The status-pill colour. A paused run is a calm, informative state with the accent link tone, never the
 * danger tone reserved for a real failure.
 */
function statusTone(status: StoryRunProgressStatus): CSSProperties {
  const base: CSSProperties = { padding: '0 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', border: '1px solid var(--dsw-alias-border-primary, var(--dsw-alias-link))' }
  if (status === 'completed') return { ...base, color: successTone }
  if (status === 'failed') return { ...base, color: dangerTone }
  if (status === 'awaiting_approval') return { ...base, color: 'var(--dsw-alias-link)', border: '1px solid var(--dsw-alias-link)' }
  return base
}

/** @param state - One milestone state. @returns Its chip style. */
function phaseChipStyle(state: ProgressPhaseState): CSSProperties {
  const base: CSSProperties = { padding: '2px 8px', borderRadius: 999, fontSize: 12, whiteSpace: 'nowrap', border: '1px solid var(--dsw-alias-border-primary, var(--dsw-alias-link))', color: 'var(--dsw-alias-label-secondary)' }
  if (state === 'active') return { ...base, color: 'var(--dsw-alias-label-primary)', fontWeight: 600 }
  if (state === 'failed') return { ...base, color: dangerTone }
  return base
}

/** @param status - One chapter state. @returns Its chip style. */
function chapterChipStyle(status: StoryRunChapterStatus): CSSProperties {
  const base: CSSProperties = { padding: '2px 8px', borderRadius: 999, fontSize: 12, whiteSpace: 'nowrap', border: '1px solid var(--dsw-alias-border-primary, var(--dsw-alias-link))', color: 'var(--dsw-alias-label-secondary)' }
  if (status === 'failed') return { ...base, color: dangerTone }
  if (status === 'completed') return { ...base, color: successTone }
  return base
}

/**
 * The checkpoint this card should name. The settled tool result wins; a live pause falls back to the reported phase.
 * A phase that is not a checkpoint, or a pause that never recorded one, stays undefined so the generic copy remains.
 * @param result - Settled tool result, when the call has one.
 * @param progress - Live host progress, when the projection has one.
 * @returns The checkpoint to render, or undefined for the historical fallback.
 */
function approvalCheckpointOf(result: StoryRunResult | undefined, progress: StoryRunProgress | undefined): ApprovalCheckpoint | undefined {
  if (result?.checkpoint !== undefined) return result.checkpoint
  if (progress?.status !== 'awaiting_approval') return undefined
  return (APPROVAL_CHECKPOINT_VALUES as readonly string[]).includes(progress.phase) ? progress.phase as ApprovalCheckpoint : undefined
}

/**
 * The live progress panel: actual phase, actual chapter states and the actual running step.
 * It renders only from the host projection; a stalled run stops moving instead of inventing a percentage.
 * @param progress - Validated host progress of this exact call.
 * @param checkpoint - Pause checkpoint already resolved for this card, if any.
 * @param t - Localized copy.
 * @returns The progress section.
 */
function progressSection(progress: StoryRunProgress, checkpoint: ApprovalCheckpoint | undefined, t: StoryRunProps['t']): ReactElement {
  const milestones = milestonesOf(progress)
  const completedChapters = progress.chapters.filter(chapter => chapter.status === 'completed').length
  const scope = progress.operation === 'revise'
    ? t('run.progress.scope.revise')
    : t('run.progress.scope.write', { from: progress.targetChapters[0] ?? 1, to: progress.targetChapters.at(-1) ?? 1 })
  const breakpoint = progress.status === 'failed' || progress.status === 'stopped'
  const paused = progress.status === 'awaiting_approval'
  const statusLabel = t(paused && checkpoint !== undefined ? APPROVAL_STATUS[checkpoint] : STATUS_LABEL[progress.status])
  const approvalHint = paused ? t(checkpoint === undefined ? 'run.progress.awaiting-approval' : APPROVAL_HINT[checkpoint]) : undefined
  return <section data-progress="true" style={progressStyle}>
    <div style={progressRowStyle}>
      <strong>{scope}</strong>
      <span style={secondaryStyle}>{t('run.progress.chapters', { completed: completedChapters, total: progress.chapters.length })}</span>
      <span data-progress-status={progress.status} style={statusTone(progress.status)} {...(paused && checkpoint !== undefined ? { 'data-approval-checkpoint': checkpoint } : {})}>{statusLabel}</span>
    </div>
    {approvalHint !== undefined && <div data-progress-approval="true" style={{
      ...secondaryStyle, color: 'var(--dsw-alias-link)', borderInlineStart: '2px solid var(--dsw-alias-link)', paddingInlineStart: 8,
    }} {...(checkpoint === undefined ? {} : { 'data-approval-checkpoint': checkpoint })}>{approvalHint}</div>}
    <div data-progress-phases="true" style={chipRowStyle}>
      {milestones.map((milestone, index) => {
        const state = phaseState(progress, milestone, index)
        return <span key={milestone.phase} data-phase={milestone.phase} data-phase-state={state} style={phaseChipStyle(state)}>
          {PHASE_ICON[state]} {t(milestone.label)}
        </span>
      })}
    </div>
    {progress.chapters.length > 0 && <div data-progress-chapters="true" style={chipRowStyle}>
      {progress.chapters.map(chapter => {
        const stage = chapterStageLabel(chapter.status)
        return <span key={chapter.chapterNumber} data-chapter={chapter.chapterNumber} data-chapter-status={chapter.status} style={chapterChipStyle(chapter.status)}>
          {CHAPTER_ICON[chapter.status]} {t('run.progress.chapter', { chapter: chapter.chapterNumber })}
          {stage === undefined ? undefined : ` · ${t(stage)}`}
          {chapter.repairRound === undefined || chapter.repairRound < 1 ? undefined
            : <b data-repair-round={chapter.repairRound} style={repairBadgeStyle}>{t('run.progress.repair', { round: chapter.repairRound })}</b>}
        </span>
      })}
    </div>}
    {progress.status === 'running' && progress.activeSteps.length > 0 && <div data-progress-active="true" style={progressRowStyle}>
      <span style={secondaryStyle}>{t('run.progress.active')}</span>
      {progress.activeSteps.map((step, index) => <span key={`${index}:${step.label}`} data-active-step={step.label} style={{ ...secondaryStyle, color: 'var(--dsw-alias-label-primary)' }}>
        {step.label}
        {step.model !== undefined && <code data-step-model={step.model} style={modelBadgeStyle}>{step.model}</code>}
        {step.repairRound > 0 && <b data-repair-round={step.repairRound} style={repairBadgeStyle}>{t('run.progress.repair', { round: step.repairRound })}</b>}
      </span>)}
    </div>}
    {breakpoint && <div data-progress-active="true" data-progress-breakpoint={progress.status} style={{ ...secondaryStyle, color: dangerTone }}>
      {progress.status === 'failed'
        ? t('run.progress.failed-at', { step: progress.failedStepLabel ?? t('run.progress.unknown-step') })
        : t('run.progress.stopped-at', { step: progress.failedStepLabel ?? t('run.progress.unknown-step') })}
    </div>}
  </section>
}

/**
 * Subscribe to accumulated host deliveries before the owning Tool settles.
 * @param props - Actual call identity and native Session services; only a click opens a recorded path.
 * @returns Live stage versions and actual run progress, preserved on failure, interruption and stop.
 */
export function StoryRun({ callId, toolName, block, useProjection, openFile, inspect, t }: StoryRunProps): ReactElement {
  const value = useProjection('story-stage-deliveries')
  const projection = value === undefined ? undefined : parseStoryStageDeliveries(value)
  const call = projection?.calls.find(item => item.callId === callId)
  const deliveries = call?.deliveries
  const progress = call?.progress
  const settled = 'kind' in block
  const result = settled && !block.isError ? readStoryRunResult(block.content) : undefined
  const state = !settled ? 'running' : block.isError ? 'failed' : result === undefined ? 'invalid-result' : result.status
  const approvalCheckpoint = approvalCheckpointOf(result, progress)
  const stateKey = (approvalCheckpoint !== undefined && (state === 'awaiting_approval' || state === 'running')
    ? APPROVAL_STATE[approvalCheckpoint]
    : `run.state.${state}`) as StoryPreviewKey
  const deliveryState = value === undefined ? 'waiting' : projection === undefined ? 'invalid'
    : deliveries === undefined || deliveries.length === 0 ? 'empty' : 'ready'
  const rows = deliveries ?? []
  const archives = rows.filter(item => item.source.kind === 'archive')
  const archive = latestOf(archives)
  const current = new Map<DeliveryCategory, StoryStageDelivery[]>()
  const history: StoryStageDelivery[] = archives.filter(item => item !== archive)
  for (const category of categoryOrder) {
    const matched = rows.filter(item => item.source.kind === 'artifact' && categoryOf(item.description) === category)
    const bySlot = new Map<string, StoryStageDelivery[]>()
    for (const item of matched) {
      const slot = slotOf(item)
      bySlot.set(slot, [...bySlot.get(slot) ?? [], item])
    }
    const heads: StoryStageDelivery[] = []
    for (const versions of bySlot.values()) {
      const ordered = [...versions].sort((left, right) => left.eventSeq - right.eventSeq)
      const head = ordered.at(-1)
      if (head !== undefined) heads.push(head)
      history.push(...ordered.slice(0, -1))
    }
    heads.sort((left, right) => slotRank(left) - slotRank(right) || left.eventSeq - right.eventSeq)
    if (heads.length > 0) current.set(category, heads)
  }
  history.push(...rows.filter(item => item.source.kind === 'rejected-output'))
  const title = archive === undefined ? undefined : archiveTitle(archive.description)
  const fileRow = (delivery: StoryStageDelivery, rejected: boolean): ReactElement => <li key={`${delivery.eventSeq}:${delivery.source.kind}:${sourceKey(delivery)}`}
    data-event-seq={delivery.eventSeq} data-source={delivery.source.kind}>
    <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
      <div style={{ overflowWrap: 'anywhere' }}>{delivery.description}</div>
      {rejected && <div style={secondaryStyle}>{t('run.rejected-output')}</div>}
      <details>
        <summary style={secondaryStyle}>{shortPath(delivery.path)}</summary>
        <code style={{ ...secondaryStyle, overflowWrap: 'anywhere' }}>{delivery.path}</code>
      </details>
      <button type="button" data-open-stage={true} style={actionStyle} onClick={() => openFile(delivery.path)}>{t('card.open')}</button>
    </div>
  </li>

  return <div data-tool={toolName} data-state={state} style={cardStyle}>
    <strong>{t('run.title')}</strong>
    <div role="status" aria-live="polite" style={secondaryStyle} {...(approvalCheckpoint === undefined ? {} : { 'data-approval-checkpoint': approvalCheckpoint })}>{t(stateKey)}</div>
    <div role="status" aria-live="polite" style={secondaryStyle}>
      {t(`run.deliveries.${deliveryState}`, { count: deliveries?.length ?? 0 })}
    </div>
    {progress !== undefined && progressSection(progress, approvalCheckpoint, t)}
    {archive !== undefined && <section data-archive="true" style={heroStyle}>
      <div style={secondaryStyle}>{t('run.archive.kicker')}</div>
      <strong>{title === undefined ? t('run.archive.untitled') : t('run.archive.title', { title })}</strong>
      <div style={secondaryStyle}>{t('run.archive.hint')}</div>
      <button type="button" data-open-archive={true} style={heroButtonStyle} onClick={() => openFile(archive.path)}>{t('run.archive.open')}</button>
    </section>}
    {current.size > 0 && <div aria-label={t('run.documents')} style={{ display: 'grid', gap: 12 }}>
      {categoryOrder.flatMap(category => {
        const deliveriesForCategory = current.get(category)
        if (deliveriesForCategory === undefined || deliveriesForCategory.length === 0) return []
        return [<section key={category} data-category={category} style={{ display: 'grid', gap: 6 }}>
          <div style={secondaryStyle}>{t(`run.group.${category}`)}</div>
          <ol style={groupStyle}>{deliveriesForCategory.map(delivery => fileRow(delivery, false))}</ol>
        </section>]
      })}
    </div>}
    {history.length > 0 && <details>
      <summary style={{ cursor: 'pointer' }}>{t('run.history', { count: history.length })}</summary>
      <ol aria-label={t('run.history', { count: history.length })} style={{ ...groupStyle, marginTop: 8 }}>
        {history.map(delivery => fileRow(delivery, delivery.source.kind === 'rejected-output'))}
      </ol>
    </details>}
    {inspect !== undefined && <button type="button" style={actionStyle} onClick={inspect}>{t('card.inspect')}</button>}
  </div>
}
