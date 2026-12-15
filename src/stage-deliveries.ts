/** Native file delivery and replayable projection of completed writing stages. */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { ProjectionHandle } from '@deepseek-ai/dsh-session-projection'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { appendPluginRecord, pluginRecordOf } from '@deepseek-ai/dsh-session-store'
import type {} from '@deepseek-ai/dsh-tool-present/types'
import type {} from '@deepseek-ai/dsh-session-projection'
import { z } from 'zod'
import { parseArtifactId, parseNovelId, type Actor, type Artifact, type ArtifactId, type NovelId } from './contracts.ts'
import { buildNovelArchiveModel } from './archive-model.ts'
import { archiveFilename, renderNovelArchiveHtml } from './archive-html.ts'
import { parseAttemptId, parseRunId, type RunId, type RunStore } from './run-store.ts'
import type { WritingService } from './service.ts'
import { projectDocument, projectPublishedArtifact } from './projection.ts'
import { parseStoredReview, StageOutputSchemas } from './stage-output.ts'
import { writingActor } from './tools.ts'
import { parseStoryRunProgress, parseStoryStageDeliveries, type StoryRunProgress, type StoryStageDeliverySource, type StoryStageDeliveries } from './stage-delivery.ts'

interface DeliveryIdentity { readonly callId: string; readonly runId: string; readonly source: StoryStageDeliverySource }
/** The record type this plugin writes onto the owning Session log for live run progress. */
export const RUN_PROGRESS_RECORD_TYPE = 'plugin:dsh-story-weaver/run-progress' as const

declare module '@deepseek-ai/dsh-session/types' {
  interface PluginRecordMap {
    /** One live-progress snapshot of the writing call that owns it; the projection stamps its Session sequence. */
    'plugin:dsh-story-weaver/run-progress': { readonly callId: string; readonly progress: Omit<StoryRunProgress, 'updatedAtSeq'> }
  }
}

const projectionKey = 'story-stage-deliveries'
const projectionSchema = z.custom<StoryStageDeliveries>(value => parseStoryStageDeliveries(value) !== undefined, 'Invalid writing-stage delivery projection')

function sourceId(source: StoryStageDeliverySource): string {
  if (source.kind === 'artifact') return source.artifactId
  if (source.kind === 'rejected-output') return source.attemptId
  return source.novelId
}
function sameSource(left: StoryStageDeliverySource, right: StoryStageDeliverySource): boolean { return left.kind === right.kind && sourceId(left) === sourceId(right) }
function invocationId(identity: DeliveryIdentity): ToolCallId {
  return brandString<ToolCallId>(['dsh-story-present', 'v1', identity.callId, identity.runId, identity.source.kind, sourceId(identity.source), randomUUID()].map(encodeURIComponent).join('/'))
}
function readIdentity(callId: string): DeliveryIdentity | undefined {
  const parts = callId.split('/')
  if (parts.length !== 7 || parts[0] !== 'dsh-story-present' || parts[1] !== 'v1') return undefined
  try {
    const owner = decodeURIComponent(parts[2]!)
    const runId = parseRunId(decodeURIComponent(parts[3]!))
    const id = decodeURIComponent(parts[5]!)
    if (owner.trim().length === 0 || !z.uuid().safeParse(parts[6]).success) return undefined
    let source: StoryStageDeliverySource
    if (parts[4] === 'artifact') source = { kind: 'artifact', artifactId: parseArtifactId(id) }
    else if (parts[4] === 'rejected-output') source = { kind: 'rejected-output', attemptId: parseAttemptId(id) }
    else if (parts[4] === 'archive') source = { kind: 'archive', novelId: parseNovelId(id) }
    else return undefined
    return { callId: owner, runId, source }
  } catch (error) {
    if (error instanceof URIError || error instanceof z.ZodError) return undefined
    throw error
  }
}
/**
 * The path `present` will commit. DSH 0.3.0 records `fs.processPath` (the execution-world path),
 * which can differ from a display path when the workspace path contains a symlink.
 */
async function hostPresentPath(ctx: Context, exec: ToolExecution, path: string): Promise<string> {
  const agent = exec.agent
  if (agent === undefined) return path
  const directory = ctx.get('workingDirectory') as { ensure?(agent: NonNullable<ToolExecution['agent']>, signal: AbortSignal): Promise<string> } | undefined
  const cwd = typeof directory?.ensure === 'function' ? await directory.ensure(agent, exec.signal) : agent.session.header.cwd
  const target = await ctx.fs.resolve(path, { ...(cwd === undefined ? {} : { cwd }), signal: exec.signal })
  return ctx.fs.processPath(target)
}

function deliveryEvent(event: SessionEvent) {
  if (event.type !== 'deliverables/presented') return undefined
  const identity = readIdentity(event.data.callId)
  if (identity === undefined) return undefined
  const file = event.data.files[0]
  if (event.data.files.length !== 1 || file === undefined || file.path.trim().length === 0 || file.description === undefined || file.description.trim().length === 0) {
    throw new Error('Writing-stage delivery requires exactly one described file')
  }
  return { identity, path: file.path, description: file.description, eventSeq: event.seq }
}

/**
 * Register the pure built-in delivery-event fold and its complete Client value.
 * @param ctx - Plugin scope owning the Session projection registration.
 */
export function registerStageDeliveryProjection(ctx: Context): Promise<ProjectionHandle<StoryStageDeliveries>> {
  return ctx.sessionProjections.register({
    key: projectionKey, stateSchema: projectionSchema, stateVersion: 1,
    init: (): StoryStageDeliveries => ({ version: 1, calls: [] }),
    apply(state, event): StoryStageDeliveries {
      const record = pluginRecordOf(event)
      if (record !== undefined) return applyProgress(state, record.type, record.data, event.seq)
      const delivery = deliveryEvent(event)
      if (delivery === undefined) return state
      const { identity, ...file } = delivery
      const owner = state.calls.find(call => call.callId === identity.callId)
      const previous = owner?.deliveries.find(entry => entry.runId === identity.runId && sameSource(entry.source, identity.source))
      if (previous !== undefined) {
        if (previous.description !== file.description) throw new Error('Repeated writing-stage delivery changed its document')
        if (previous.path === file.path) return state
        // A delivery added after a progress record keeps that live progress on the same call.
        return { version: 1, calls: state.calls.map(call => call === owner
          ? { ...call, deliveries: call.deliveries.map(entry => entry.runId === identity.runId && sameSource(entry.source, identity.source) ? { ...entry, path: file.path } : entry) }
          : call) }
      }
      const entry = { runId: identity.runId, source: identity.source, ...file }
      // A raw output or first artifact of a call that already reported progress is appended under that progress.
      if (owner !== undefined) return { version: 1, calls: state.calls.map(call => call === owner ? { ...call, deliveries: [...call.deliveries, entry] } : call) }
      return { version: 1, calls: [...state.calls, { callId: identity.callId, deliveries: [entry] }] }
    },
    wire: { viewSchema: projectionSchema, view: state => state },
  })
}

/**
 * Fold one plugin record into the projection. A malformed record or an unknown payload never fails the Session
 * projection: it is skipped, because progress is advisory and the durable deliveries must keep restoring.
 * @param state - Current projection state.
 * @param type - The record type read from the log.
 * @param data - The record payload as committed.
 * @param seq - Session sequence of that record.
 * @returns A new state carrying the validated progress, or the same state when this record is not usable.
 */
function applyProgress(state: StoryStageDeliveries, type: string, data: unknown, seq: number): StoryStageDeliveries {
  if (type !== RUN_PROGRESS_RECORD_TYPE) return state
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return state
  const payload = data as Record<string, unknown>
  const callId = payload.callId
  if (typeof callId !== 'string' || callId.trim().length === 0) return state
  const raw = payload.progress
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return state
  const progress = parseStoryRunProgress({ ...(raw as Record<string, unknown>), updatedAtSeq: seq })
  if (progress === undefined) return state
  const owner = state.calls.find(call => call.callId === callId)
  return { version: 1, calls: owner === undefined
    ? [...state.calls, { callId, deliveries: [], progress }]
    : state.calls.map(call => call === owner ? { ...call, progress } : call) }
}

function artifactDescription(service: WritingService, actor: Actor, artifact: Artifact): string {
  let label: string
  switch (artifact.kind) {
    case 'creative-brief': label = 'Creative brief'; break
    case 'research-plan': label = 'Research plan'; break
    case 'research-evidence': label = 'Research evidence'; break
    case 'settings-dimension': label = `Settings dimension ${StageOutputSchemas.settings.parse(JSON.parse(artifact.text)).dimensionCode}`; break
    case 'settings': label = '【设定】设定集'; break
    case 'book-outline': label = '【全书大纲】全书大纲'; break
    case 'chapter-outline': label = `【章纲】第 ${StageOutputSchemas['chapter-outline'].parse(JSON.parse(artifact.text)).chapterNumber} 章章纲`; break
    case 'body': label = `【正文】第 ${StageOutputSchemas.body.parse(JSON.parse(artifact.text)).chapterNumber} 章正文`; break
    case 'continuity': label = `Chapter ${StageOutputSchemas.continuity.parse(JSON.parse(artifact.text)).chapterNumber} continuity`; break
    case 'continuity-snapshot': label = `Chapter ${StageOutputSchemas['continuity-snapshot'].parse(JSON.parse(artifact.text)).chapterNumber} continuity snapshot`; break
    case 'review': {
      const review = parseStoredReview(JSON.parse(artifact.text))
      const reviewed = service.getArtifact(actor, { novelId: artifact.novelId, artifactId: review.reviewed.artifactId })
      if (reviewed.kind === 'review') throw new Error('A writing-stage review cannot review another review')
      label = `Review of ${artifactDescription(service, actor, reviewed)}`
      break
    }
    default: { const unsupported: never = artifact.kind; throw new Error(`Unsupported writing artifact: ${unsupported}`) }
  }
  return `${label} · v${artifact.revision}`
}

/** Stage publication awaits native policy, its committed event, and Session durability. */
export class StageDeliveries {
  private readonly pending = new Map<string, Promise<void>>()
  /** @param ctx - Existing native tools, Session store, projection and filesystem services. @param service - Artifact authority. @param runs - Run and raw-output authority. @param directory - Validated relative preview directory. */
  constructor(private readonly ctx: Context, private readonly service: WritingService, private readonly runs: RunStore, directory: string | (() => string)) {
    this.directorySource = directory
  }

  private readonly directorySource: string | (() => string)
  /** Relative preview directory. A function follows a live settings value; a string is the startup snapshot. */
  private get directory(): string {
    return typeof this.directorySource === 'function' ? this.directorySource() : this.directorySource
  }

  /**
   * Advertise the run's current progress on the owning Session log as an ignorable plugin record.
   * The write is best effort: a missing or rejected record never fails writing, and the durable deliveries stay authoritative.
   * @param exec - Owning Story tool execution and cancellation; a call without an Agent records nothing.
   * @param progress - Immutable snapshot computed from actual runner state, without the Session sequence.
   */
  reportProgress(exec: ToolExecution, progress: Omit<StoryRunProgress, 'updatedAtSeq'>): void {
    const agent = exec.agent
    if (agent === undefined) return
    try { appendPluginRecord(agent.session, RUN_PROGRESS_RECORD_TYPE, { callId: exec.callId, progress }) } catch { /* Advisory: live progress never blocks writing. */ }
  }

  /**
   * Write one direct-generation prompt or raw output into the current Session workspace.
   * @param exec - Owning Story tool execution and cancellation.
   * @param actor - Workspace resolved for that Session.
   * @param runId - Durable writing run.
   * @param attemptId - Prepared attempt that owns this text.
   * @param role - `prompt` is the model-visible request; `output` is the aggregated reply.
   * @param text - Exact UTF-8 text. A second write of the same bytes is accepted.
   * @returns The verified file's display path.
   */
  async writeGenerationAudit(exec: ToolExecution, actor: Actor, runId: RunId, attemptId: string, role: 'prompt' | 'output', text: string): Promise<string> {
    return projectDocument(this.ctx, exec, actor, `${this.directory}/generation-audit/${runId}/${attemptId}/${role}.txt`, text)
  }

  /**
   * Rebuild the living HTML archive and present it once per call.
   * Later publishes overwrite the same file. A repeated path and description does not add another card.
   * @param exec - Actual owning Story tool execution.
   * @param runId - Durable writing run.
   * @param novelId - Run-owned novel.
   * @param options - Display label and clock. They do not change stored artifacts.
   * @returns After the file is current and the native delivery, if still needed, is durable.
   */
  async publishArchive(exec: ToolExecution, runId: RunId, novelId: NovelId, options: { readonly modelLabel?: string; readonly updatedAt?: string } = {}): Promise<void> {
    const identity: DeliveryIdentity = { callId: exec.callId, runId, source: { kind: 'archive', novelId } }
    return this.sequence(exec, identity, async () => {
      exec.signal.throwIfAborted()
      const actor = await writingActor(this.ctx, exec)
      if (this.runs.get(actor, runId).novelId !== novelId) throw new Error('Archive novel does not belong to the writing run')
      const novel = this.service.getNovel(actor, novelId)
      const model = buildNovelArchiveModel(this.service, actor, novelId, {
        runId,
        ...(options.modelLabel === undefined ? {} : { modelLabel: options.modelLabel }),
        ...(options.updatedAt === undefined ? {} : { updatedAt: options.updatedAt }),
      })
      const html = renderNovelArchiveHtml(model)
      const path = await projectDocument(this.ctx, exec, actor, `${this.directory}/${novelId}/${archiveFilename(novel.title)}`, html, { replaceExisting: true })
      const description = `【网页档案】《${novel.title.replace(/[\r\n]/gu, ' ')}》生成档案（推荐打开阅读）`
      await this.present(exec, identity, path, description)
    })
  }

  /** @param exec - Actual owning Story tool execution. @param runId - Durable writing run. @param novelId - Run-owned novel. @param artifactId - Exact published version. @returns After its full preview and native delivery are durable. */
  async publishArtifact(exec: ToolExecution, runId: RunId, novelId: NovelId, artifactId: ArtifactId): Promise<void> {
    const identity: DeliveryIdentity = { callId: exec.callId, runId, source: { kind: 'artifact', artifactId } }
    return this.once(exec, identity, async () => {
      const actor = await writingActor(this.ctx, exec)
      if (this.runs.get(actor, runId).novelId !== novelId) throw new Error('Artifact novel does not belong to the writing run')
      const novel = this.service.getNovel(actor, novelId)
      const artifact = this.service.getArtifact(actor, { novelId, artifactId })
      const preview = await projectPublishedArtifact(this.ctx, exec, actor, novel, artifact, this.directory)
      await this.present(exec, identity, preview.path, artifactDescription(this.service, actor, artifact))
    })
  }

  /** Run archive refreshes in order. A later refresh must not collapse into an earlier, staler write. */
  private async sequence(exec: ToolExecution, identity: DeliveryIdentity, publish: () => Promise<void>): Promise<void> {
    exec.signal.throwIfAborted()
    const key = JSON.stringify([exec.agent?.session.id, identity.callId, identity.runId, identity.source.kind, sourceId(identity.source), 'sequence'])
    const previous = this.pending.get(key) ?? Promise.resolve()
    const result = previous.then(() => publish(), () => publish())
    this.pending.set(key, result)
    try { await result } finally { if (this.pending.get(key) === result) this.pending.delete(key) }
  }

  private async once(exec: ToolExecution, identity: DeliveryIdentity, publish: () => Promise<void>): Promise<void> {
    exec.signal.throwIfAborted()
    const key = JSON.stringify([exec.agent?.session.id, identity.callId, identity.runId, identity.source.kind, sourceId(identity.source)])
    const previous = this.pending.get(key)
    if (previous !== undefined) return previous
    const result = publish()
    this.pending.set(key, result)
    try { await result } finally { this.pending.delete(key) }
  }

  private async present(exec: ToolExecution, identity: DeliveryIdentity, path: string, description: string): Promise<void> {
    const agent = exec.agent
    if (agent === undefined) throw new Error('Stage delivery requires a Session')
    const session = agent.session
    exec.signal.throwIfAborted()
    const recorded = this.ctx.sessionProjections.snapshot(session).values[projectionKey]
    if (recorded === undefined) throw new Error('Writing-stage delivery projection is unavailable')
    // ownEvents() is the append log, oldest first (Session.snapshotEvents slices this.log).
    // The first historical receipt would still name the pre-migration path and call present again.
    // The folded projection applies that log in order and keeps the latest path for this source.
    // 0.3.0 present records `fs.processPath`, not the display path projection returns. Compare and send that path.
    const recordedPath = await hostPresentPath(this.ctx, exec, path)
    const previous = recorded.calls.find(call => call.callId === identity.callId)
      ?.deliveries.find(entry => entry.runId === identity.runId && sameSource(entry.source, identity.source))
    if (previous !== undefined && previous.path === recordedPath && previous.description === description) {
      await this.ctx.sessions.flush(session)
      exec.signal.throwIfAborted()
      return
    }
    if (previous !== undefined && previous.description !== description) throw new Error('Recorded writing-stage delivery differs from the exact preview')
    if (this.ctx.tools.get('present', agent) === undefined) throw new Error('Writing requires the native present tool in this Agent scope')
    const agents = this.ctx.get('agents')
    if (agents === undefined) throw new Error('Stage delivery requires the host agents service')
    const turn = agents.turnBoundaryOf(session)
    if (turn.openTurnStartSeq === null) throw new Error('Stage delivery requires an open turn')
    const callId = invocationId(identity)
    const fromSeq = session.seq
    const presented = await this.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: callId, name: 'present', arguments: JSON.stringify({ files: [{ path: recordedPath, description }] }) }],
      agent, signal: exec.signal,
    })
    const result = presented.results.find(item => item.callId === callId)?.result
    if (result === undefined) throw new Error('Native present returned without its batch result')
    if (result.isError) throw new Error(`Writing-stage presentation failed: ${result.error.message}`, { cause: result.error })
    const events = session.snapshotEvents(fromSeq).filter(event => event.type === 'deliverables/presented' && event.data.callId === callId)
    if (events.length !== 1) throw new Error('Native present returned without its exact committed delivery event')
    const event = events[0]!
    if (event.type !== 'deliverables/presented' || event.data.turn !== turn.lastTurn) throw new Error('Native present recorded a different writing turn')
    const committed = deliveryEvent(event)
    if (committed === undefined || committed.path !== recordedPath || committed.description !== description) throw new Error('Native present recorded a different writing-stage document')
    await this.ctx.sessions.flush(session)
    exec.signal.throwIfAborted()
  }
}
