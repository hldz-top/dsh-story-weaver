/** Native end-to-end writing fixture; generated prose is deterministic test data, not a quality sample. */
import { join } from 'node:path'
import type { FinishReason, GenerateOptions } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import Storage from '@deepseek-ai/dsh-storage'
import * as JsonStorage from '@deepseek-ai/dsh-storage-json'
import * as SqliteStorage from '@deepseek-ai/dsh-storage-sqlite'
import * as DomainStorage from '@deepseek-ai/dsh-storage-domain'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import WebRuntime, { type WebFetchProvider, type WebSearchProvider } from '@deepseek-ai/dsh-web'
import * as ToolWeb from '@deepseek-ai/dsh-tool-web'
import * as Present from '@deepseek-ai/dsh-tool-present'
import { StageDeliveries, registerStageDeliveryProjection } from '../../src/stage-deliveries.ts'
import { z } from 'zod'
import { artifactIdSchema, artifactKinds, novelIdSchema, parseRequestId, requestIdSchema, type Actor, type ArtifactId } from '../../src/contracts.ts'
import { openWritingService } from '../../src/service.ts'
import { openRunStore, type RunExecutionLimits } from '../../src/run-store.ts'
import { WritingRunner, type StartWritingInput } from '../../src/writing-runner.ts'
import { registerWritingTools } from '../../src/tools.ts'
import { registerResearchTools } from '../../src/research-tools.ts'
import { researchNecessitySchema } from '../../src/research-planning.ts'
import { BODY_PATCH_REQUIREMENT } from '../../src/body-repair.ts'
import { CHARACTER_SHEET_PATCH_REQUIREMENT } from '../../src/character-sheet-repair.ts'
import { OUTLINE_PATCH_REQUIREMENT } from '../../src/outline-repair.ts'
import { StageOutputSchemas } from '../../src/stage-output.ts'
import { settingsCollectionSchema } from '../../src/manuscript-records.ts'
import { call } from './model.ts'
import { useStageFixture } from './stage-fixture.ts'

const inputRef = z.object({ artifactId: artifactIdSchema, sha256: z.string().optional() })
const promptInput = inputRef.extend({ kind: z.enum(artifactKinds), chars: z.number().int().nonnegative(), view: z.enum(['prose', 'feed']).optional() })
const artifactRef = z.strictObject({ id: artifactIdSchema, kind: z.enum(artifactKinds), revision: z.number().int().positive(), sha256: z.string().optional(), chars: z.number().int().nonnegative(), bytes: z.number().int().nonnegative() })
const promptData = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('research'), novelId: novelIdSchema, briefArtifactId: artifactIdSchema, purpose: z.string(), inputs: z.array(artifactRef), requestId: requestIdSchema, necessity: researchNecessitySchema.optional() }),
  z.object({ kind: z.literal('research-planning'), novelId: novelIdSchema, briefArtifactId: artifactIdSchema, purpose: z.string(), inputs: z.array(artifactRef), requestId: requestIdSchema, outputTarget: z.record(z.string(), z.unknown()) }),
  z.object({ kind: z.enum(['settings', 'review', 'book-outline', 'chapter-outline', 'body', 'polish', 'continuity', 'continuity-snapshot']), novelId: novelIdSchema, inputs: z.array(promptInput), task: z.string(), requirements: z.array(z.string()) }),
  z.object({ kind: z.literal('review-citation-repair'), novelId: novelIdSchema, inputs: z.array(promptInput), items: z.array(z.object({ location: z.string(), claim: z.record(z.string(), z.unknown()), rejected: z.array(z.object({ artifactId: z.string(), quote: z.string(), hostReason: z.string() })) })) }),
])
const taskSchema = z.object({
  revisionInstructions: z.string().optional(), validationError: z.string().nullable().optional(),
  inputRefs: z.array(inputRef), dimensionCode: z.string().optional(), chapterNumber: z.number().int().positive().optional(),
  batch: z.enum(['draft', 'consistency', 'repair']).optional(), codes: z.array(z.string()).optional(),
  chapterCount: z.number().int().positive().optional(), sceneIds: z.array(z.string()).optional(),
  obligations: z.array(z.object({ id: z.string(), description: z.string() })).optional(),
  requiredChecks: z.array(z.enum(['completeness', 'consistency', 'obligations', 'continuity', 'length', 'style', 'pov', 'character'])).optional(),
  reviewed: inputRef.optional(), bodyId: artifactIdSchema.optional(),
  measuredWordCount: z.number().nullable().optional(),
  measuredLength: z.object({ status: z.enum(['within-range', 'too-short', 'too-long']), blocking: z.boolean() }).nullable().optional(),
  paragraphs: z.array(z.object({ id: z.string(), sha256: z.string().optional(), text: z.string() })).optional(),
  checklistItems: z.array(z.object({ id: z.string(), statement: z.string() })).optional(),
})
const pageSchema = z.object({
  novelId: novelIdSchema, artifactId: artifactIdSchema, kind: z.enum(artifactKinds), revision: z.number(), sha256: z.string().optional(),
  offset: z.number(), nextOffset: z.number(), totalChars: z.number(), text: z.string(), eof: z.boolean(), view: z.enum(['stored', 'prose', 'feed']),
})

/** Exact source text accumulated only from completed native reader pages. */
export interface WritingFixtureSource { readonly artifactId: ArtifactId; readonly kind: (typeof artifactKinds)[number]; readonly text: string; readonly view?: 'stored' | 'prose' | 'feed'
  /** For a prose read, the exact stored text, looked up by the harness (not visible to the child) so tests can identify the source. */
  readonly stored?: string }
/** One child has independent task, paging and model-request observations. */
export interface WritingFixtureStage {
  readonly sessionId: SessionId
  readonly kind: z.infer<typeof promptData>['kind']
  /** Parsed TASK_DATA envelope, e.g. the research purpose or planning outputTarget. */
  readonly data: z.infer<typeof promptData>
  readonly task: z.infer<typeof taskSchema> | null
  readonly sources: ReadonlyMap<ArtifactId, WritingFixtureSource>
  readonly requestCount: number
  readonly readPages: number
  /** structured_output calls the native tool rejected in this child (schema-level), each followed by an in-turn corrected call. */
  readonly nativeRejections: number
  /** Exact model-visible prompt, including inlined inputs when the stage calls ctx.llm directly. */
  readonly prompt: string
}
/** Optional deterministic interventions affect model output, never bypass native tools or stores. */
export interface WritingFixtureOptions {
  /** Operator-side required-settings bypass (plugin config allowIncompleteSettings). Default true: most fixtures run partial settings. */
  readonly allowIncompleteSettings?: boolean
  readonly backend?: 'json' | 'sqlite'
  readonly maxReadChars?: number
  readonly executionLimits?: Partial<RunExecutionLimits>
  readonly intervene?: (stage: WritingFixtureStage, output: object) => object
  readonly onChildRequest?: (stage: WritingFixtureStage, request: GenerateOptions) => void
  /** Replace a generated candidate/review call with a native model finish, e.g. a malformed structured_output attempt. */
  readonly injectFinish?: (stage: WritingFixtureStage) => FinishReason | undefined
  /** Like a model reading the tool error, resubmit the unmodified value after the native structured_output tool rejects an intervened one. Default: the child fails. */
  readonly correctNativeRejections?: boolean
  /** Awaited before this child's next tool or structured reply. The model signal still aborts the wait. */
  readonly pauseChild?: (stage: WritingFixtureStage) => Promise<void> | void
  /** Replace the offline search provider. Default returns no sources. */
  readonly webSearch?: WebSearchProvider['search']
  /** Replace the offline fetch provider. Default returns one 200 text page. */
  readonly webFetch?: WebFetchProvider['fetch']
  /** When false, the host has no web_search or web_fetch registration. Default true. */
  readonly registerWebTools?: boolean
  /** When false, the host registers web_search but not web_fetch. Default true. */
  readonly registerWebFetchTool?: boolean
  /** Plugin flag for settings snapshot reuse. Default true. */
  readonly reuseSettingsSnapshot?: boolean
  /** Passed to the runner. Omitted keeps the runner default. */
  readonly bodyPatchFallback?: boolean
  /** Passed to the runner. Omitted keeps character cards on for prompt version 15. */
  readonly characterSheet?: boolean
  /** Passed to the runner. Omitted keeps scene cast on for prompt version 15. */
  readonly sceneCast?: boolean
  /** Passed to the runner. Omitted keeps the chapter-1 opening check on. */
  readonly openingIn50?: boolean
  /** Run-store raw output cap. Default 262144. */
  readonly maxOutputBytes?: number
  /** Creative brief stored on the fixture novel. Default is the fog-harbor premise, which states no numbered required events. */
  readonly brief?: string
  /**
   * Planning decision this fixture returns for every research-planning capture. `external-required` adds one external
   * question, so the run keeps its real research-execution child: the child performs one native web_search and cites
   * the recorded snippet. Default `input-only`, which takes the host fast-path and starts no research child.
   */
  readonly researchPlanning?: 'input-only' | 'external-required'
}
interface ChildState extends WritingFixtureStage {
  nativeRejections: number
  readonly sources: Map<ArtifactId, WritingFixtureSource>
  requestCount: number
  readPages: number
  inputIndex: number
  offset: number
  text: string
  researchPhase: number
  planId: ArtifactId | null
  /** Exact usable range the external research child selected from its recorded story_research_results index. */
  researchSelection: { readonly callId: string; readonly sourceIndex: number; readonly offset: number; readonly limit: number } | null
  pending: { readonly callId: string; readonly name: string } | null
}

function required<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Writing fixture task is missing ${label}`)
  return value
}

/** Marker of the version-19 plain-prose body brief; that channel has no TASK_DATA/HOST_INPUTS envelope. */
const PLAIN_PROSE_MARKER = '# 写作要求'
/** Suffix the fixture's deterministic polish reply adds to every approved scene. */
const POLISH_MARKER = '润色定稿'
/** One scene marker line of a version-19 body reply. */
const PLAIN_SCENE_MARKER = /^===\s*SCENE\s+([^\s=]+)\s*===$/gmu

/** @param request - Direct model request. @returns The version-19 plain body prompt, or null for the JSON channel. */
function plainProsePrompt(request: GenerateOptions): string | null {
  const texts = request.messages.flatMap(message => message.content.flatMap(block => block.type === 'text' ? [block.text] : []))
  return texts.find(text => text.includes(PLAIN_PROSE_MARKER) && /^===\s*SCENE\s+/mu.test(text)) ?? null
}

/**
 * Metadata a plain-prose body prompt states in Chinese: the chapter number, the ordered scene ids, and the host
 * validation failure. The fixture reads them exactly as a model would, then runs the same generate/intervene hooks.
 * @param prompt - The plain body prompt.
 * @returns A synthetic task the shared body generator can use.
 */
function proseBodyTask(prompt: string): z.infer<typeof taskSchema> {
  const chapter = /本章为第\s*(\d+)\s*章/u.exec(prompt)
  const sceneIds = [...prompt.matchAll(PLAIN_SCENE_MARKER)].map(match => match[1]!)
  const failure = /【宿主校验错误】\n?([\s\S]*?)(?=\n\n【|\n\n#|$)/u.exec(prompt)
  const validationError = failure === null ? null : failure[1]!.trim()
  // The synthetic reference only keeps the shared body schema valid; the host parser builds the real inputRefs.
  return { inputRefs: [{ artifactId: artifactIdSchema.parse('artifact_00000000-0000-4000-8000-000000000001') }], chapterNumber: chapter === null ? 1 : Number(chapter[1]), sceneIds, obligations: [], validationError }
}

/** Material section headings of the version-19 body brief, mapped to the artifact kind they were served from. */
const PROSE_SECTION_KINDS: Readonly<Record<string, WritingFixtureSource['kind']>> = {
  创作简报: 'creative-brief', 硬事实设定卡: 'settings', 前章连续性: 'continuity-snapshot',
  本章书纲要点: 'book-outline', 本章场景大纲: 'chapter-outline', 上一版正文: 'body', 评审意见: 'review',
  研究资料: 'research-evidence', 其他资料: 'continuity',
}
/** One material heading, numbered when the same kind appears more than once. */
const PROSE_SECTION_HEADER = /^## (创作简报|硬事实设定卡|前章连续性|本章书纲要点|本章场景大纲|上一版正文|评审意见|研究资料|其他资料)(?:（\d+）)?$/gmu

/**
 * Materials a version-19 body brief inlines. The fixture treats them as the inputs it read, so an intervention that
 * inspects `stage.sources` (a revision's inherited fact, the snapshot count of a parallel chapter) still sees them.
 * @param prompt - The plain body prompt.
 * @returns One source per material, with a synthetic artifact id.
 */
function proseSources(prompt: string): Map<ArtifactId, WritingFixtureSource> {
  const sources = new Map<ArtifactId, WritingFixtureSource>()
  const start = prompt.indexOf('# 参考材料')
  if (start < 0) return sources
  const tail = prompt.indexOf('\n# 输出格式', start)
  const block = prompt.slice(start, tail < 0 ? undefined : tail)
  const headers = [...block.matchAll(PROSE_SECTION_HEADER)]
  headers.forEach((header, index) => {
    const from = (header.index ?? 0) + header[0].length
    const to = index + 1 < headers.length ? headers[index + 1]!.index! : block.length
    const text = block.slice(from, to).trim()
    if (text.length === 0) return
    const id = artifactIdSchema.parse(`artifact_${(index + 1).toString(16).padStart(8, '0')}`)
    const kind = PROSE_SECTION_KINDS[header[1]!]!
    // Version 19 serves the outlines as this chapter's feed and every other material verbatim.
    const view = kind === 'book-outline' || kind === 'chapter-outline' ? 'feed' as const : 'stored' as const
    sources.set(id, { artifactId: id, kind, text, view })
  })
  return sources
}

/** @param output - Body value produced by the shared generator. @returns Its scene-marked Markdown reply. */
function proseReply(output: object): string {
  const scenes = (output as { scenes?: { sceneId: string; text: string }[] }).scenes
  if (!Array.isArray(scenes) || scenes.length === 0) throw new Error('Plain-prose body output has no scenes')
  return scenes.map(scene => `=== SCENE ${scene.sceneId} ===\n\n${scene.text}`).join('\n\n')
}

function promptText(request: GenerateOptions): string {
  const marker = '\n\nTASK_DATA\n\n'
  const prompts = request.messages.flatMap(message => message.content.flatMap(block => block.type === 'text' && block.text.includes(marker) ? [block.text] : []))
  if (prompts.length !== 1) throw new Error('Native writing child must have exactly one logged TASK_DATA prompt')
  return prompts[0]!
}

function taskBody(prompt: string): string {
  const marker = '\n\nTASK_DATA\n\n'
  const body = prompt.slice(prompt.indexOf(marker) + marker.length)
  const end = body.indexOf('\n\nHOST_INPUTS\n\n')
  return end < 0 ? body : body.slice(0, end)
}

function readTask(request: GenerateOptions): z.infer<typeof promptData> {
  return promptData.parse(JSON.parse(taskBody(promptText(request))))
}

function pendingResult(request: GenerateOptions, callId: string): unknown {
  const result = request.messages.findLast(message => message.role === 'tool' && message.toolCallId === callId)
  if (result?.role !== 'tool' || result.isError !== false || result.content.length !== 1 || result.content[0]?.type !== 'text') {
    const reason = result?.role === 'tool' ? result.content.filter(block => block.type === 'text').map(block => block.text).join('\n') : 'Missing logged result'
    throw new Error(`Native writing fixture call ${callId} failed: ${reason}`)
  }
  return JSON.parse(result.content[0].text) as unknown
}

/** @param state - Research child. @returns The frozen question list its task carries; a legacy run without a planning capture keeps the fixture question. */
function frozenQuestions(state: ChildState): readonly { readonly id: string; readonly kind: 'internal' | 'creative' | 'external'; readonly question: string; readonly reason: string }[] {
  if (state.data.kind !== 'research') return []
  return state.data.necessity?.questions ?? [{ id: 'fixture-fiction', kind: 'creative', question: state.data.purpose, reason: 'This fixture is wholly fictional; its supplied story rules are authorial choices.' }]
}

/** @param state - Research child. @returns Whether its frozen plan includes an external question. */
function isExternalResearch(state: ChildState): boolean {
  return state.data.kind === 'research' && frozenQuestions(state).some(question => question.kind === 'external')
}

/** @param purpose - Research purpose of this planning capture. @param planning - Selected fixture decision. @returns The planning decision the run admits. */
function planningDecision(purpose: string, planning: 'input-only' | 'external-required'): object {
  const creative = { id: 'fixture-fiction', kind: 'creative', question: purpose, reason: 'This fixture is wholly fictional; its supplied story rules are authorial choices.' }
  if (planning === 'input-only') return { mode: 'input-only', reason: 'The supplied premise defines this fictional output.', questions: [creative], externalRequirements: [] }
  const external = { id: 'fixture-external', kind: 'external', question: 'What does the recorded fixture page state about the harbor light?', reason: 'The fixture grounds one real-world detail through its native retrieval tools.' }
  return { mode: 'external-required', reason: 'The fixture requires one real-world fact that the supplied inputs do not establish.', questions: [external, creative],
    externalRequirements: [{ questionId: external.id, outputDecision: 'Ground the harbor-light detail in a real reference.', missingFact: 'The recorded fixture page statement.' }] }
}

/** @param value - story_research_results output. @returns The first usable recorded range, or null when nothing is usable. */
function researchSelection(value: unknown): ChildState['researchSelection'] {
  const observations = z.array(z.object({
    callId: z.string(), status: z.enum(['succeeded', 'failed']),
    sources: z.array(z.object({ sourceIndex: z.number().int().nonnegative(), eligibility: z.enum(['usable', 'http-error', 'empty', 'suspect-encoding']),
      bodyStart: z.number().int().nonnegative(), bodyEnd: z.number().int().nonnegative() })),
  })).parse(value)
  for (const observation of observations) {
    if (observation.status !== 'succeeded') continue
    for (const source of observation.sources) {
      if (source.eligibility !== 'usable' || source.bodyEnd <= source.bodyStart) continue
      return { callId: observation.callId, sourceIndex: source.sourceIndex, offset: source.bodyStart, limit: source.bodyEnd - source.bodyStart }
    }
  }
  return null
}

/** @param state - Research child that read its inputs. @returns One adequate finding per frozen question, citing recorded evidence only for an external one. */
function researchFindings(state: ChildState): object[] {
  if (state.data.kind !== 'research') throw new Error('Research findings require the research stage task')
  const data = state.data
  return frozenQuestions(state).map(question => {
    if (question.kind !== 'external') return { questionId: question.id, callIds: [], selections: [], conclusion: `Preserve the fictional premise: ${source(state, data.briefArtifactId).text}`, adequate: true }
    const selection = state.researchSelection
    if (selection === null) throw new Error('Fixture external research found no usable recorded source')
    return { questionId: question.id, callIds: [selection.callId], selections: [selection], conclusion: 'The recorded fixture page establishes the harbor light detail.', adequate: true }
  })
}

function inputs(state: ChildState) {
  return (state.data.kind === 'research' || state.data.kind === 'research-planning')
    ? state.data.inputs.map(ref => ({ artifactId: ref.id, kind: ref.kind, chars: ref.chars, revision: ref.revision, view: undefined as 'prose' | undefined }))
    : state.data.inputs.map(ref => ({ ...ref, revision: null, view: ref.view }))
}

function consume(state: ChildState, request: GenerateOptions, correctNativeRejections: boolean, storedText: (id: ArtifactId) => string): void {
  if (state.pending === null) return
  if (state.pending.name === 'structured_output' && correctNativeRejections) {
    // Only a native rejection continues the turn; like a model reading the tool error, resubmit the unmodified value in the same turn.
    const result = request.messages.findLast(message => message.role === 'tool' && message.toolCallId === state.pending?.callId)
    if (result?.role !== 'tool' || result.isError !== true) throw new Error('Structured output continued without a native rejection')
    state.nativeRejections += 1
    state.pending = null
    return
  }
  if (state.pending.name === 'web_search' || state.pending.name === 'web_fetch') {
    // Native web tools render formatted text, not JSON. Only their successful recorded identity matters here: the plan's
    // source index is read back later through story_research_results.
    const result = request.messages.findLast(message => message.role === 'tool' && message.toolCallId === state.pending?.callId)
    if (result?.role !== 'tool' || result.isError !== false) {
      const reason = result?.role === 'tool' ? result.content.filter(block => block.type === 'text').map(block => block.text).join('\n') : 'Missing logged result'
      throw new Error(`Native writing fixture web call ${state.pending.callId} failed: ${reason}`)
    }
    state.researchPhase = 2
    state.pending = null
    return
  }
  const value = pendingResult(request, state.pending.callId)
  if (state.pending.name === 'story_read_artifact') {
    const page = pageSchema.parse(value)
    const ref = required(inputs(state)[state.inputIndex], 'current input')
    if (page.novelId !== state.data.novelId || page.artifactId !== ref.artifactId || page.kind !== ref.kind
      || page.totalChars !== ref.chars || (ref.revision !== null && page.revision !== ref.revision) || page.offset !== state.offset
      || page.nextOffset !== page.offset + [...page.text].length || page.nextOffset > page.totalChars
      || page.eof !== (page.nextOffset === page.totalChars) || (!page.eof && page.nextOffset <= page.offset)) throw new Error('Native artifact page differs from the exact requested source')
    state.readPages += 1
    state.text += page.text
    state.offset = page.nextOffset
    if (page.view !== (ref.view ?? 'stored')) throw new Error(`Native artifact page view ${page.view} differs from the announced input view`)
    if (page.eof) {
      // The fixture reads the exact stored text back, so its own copy is the comparison baseline.
      if (page.view === 'stored' && storedText(ref.artifactId) !== state.text) throw new Error('Completed native input pages do not match the stored source')
      state.sources.set(ref.artifactId, { artifactId: ref.artifactId, kind: ref.kind, text: state.text, view: page.view, ...(page.view === 'prose' ? { stored: storedText(ref.artifactId) } : {}) })
      state.inputIndex += 1
      state.offset = 0
      state.text = ''
    }
  } else if (state.pending.name === 'story_start_research') {
    state.planId = z.object({ planId: artifactIdSchema }).parse(value).planId
    state.researchPhase = 1
  } else if (state.pending.name === 'story_research_results') {
    state.researchSelection = researchSelection(value)
    state.researchPhase = isExternalResearch(state) ? 3 : 2
  } else if (state.pending.name === 'story_complete_research') {
    z.object({ outcome: z.enum(['not-needed', 'succeeded']), result: artifactRef }).parse(value)
    state.researchPhase = isExternalResearch(state) ? 4 : 3
  } else if (state.pending.name === 'story_get_research') {
    const plan = z.object({ planId: artifactIdSchema, outcome: z.enum(['not-needed', 'succeeded']), stale: z.literal(false), result: artifactRef }).parse(value)
    if (plan.planId !== state.planId) throw new Error('Research readback selected a different plan')
    state.researchPhase = isExternalResearch(state) ? 5 : 4
  }
  state.pending = null
}

function source(state: ChildState, id: ArtifactId): WritingFixtureSource {
  const result = state.sources.get(id)
  if (result === undefined) throw new Error('Fixture generation attempted to use an unread input')
  return result
}

function quoteCandidate(candidate: WritingFixtureSource): string {
  // Served as reader-facing prose: quote the start of its first prose line, as a model reading plain text would.
  if (candidate.view === 'prose') return candidate.text.split('\n').find(line => line.trim().length > 0)!.slice(0, 100)
  const value: unknown = JSON.parse(candidate.text)
  switch (candidate.kind) {
    case 'settings-dimension': return StageOutputSchemas.settings.parse(value).facts[0]!.statement
    case 'settings': return settingsCollectionSchema.parse(value).dimensions[0]!.facts[0]!.statement
    case 'book-outline': return StageOutputSchemas['book-outline'].parse(value).ending
    case 'chapter-outline': return StageOutputSchemas['chapter-outline'].parse(value).throughLine
    case 'body': return StageOutputSchemas.body.parse(value).scenes[0]!.text.slice(0, 100)
    case 'continuity': return StageOutputSchemas.continuity.parse(value).summary
    case 'continuity-snapshot': return StageOutputSchemas['continuity-snapshot'].parse(value).characterStatus[0]?.status ?? StageOutputSchemas['continuity-snapshot'].parse(value).usedPlotBridges[0]?.note ?? 'snapshot'
    default: throw new Error(`Unsupported fixture review target: ${candidate.kind}`)
  }
}

function generate(state: ChildState): object {
  const task = state.task
  if (task === null || (state.data.kind === 'research' || state.data.kind === 'research-planning' || state.data.kind === 'review-citation-repair')) throw new Error('Research output uses its actual native plan')
  // The declared set is a superset of what was served: a version-17 review echoes every generation input but reads
  // only the ones it is judged against.
  for (const ref of task.inputRefs) if (state.sources.has(ref.artifactId)) source(state, ref.artifactId)
  const base = { version: 1, inputRefs: task.inputRefs }
  const revision = task.revisionInstructions === undefined ? '' : `修订要求：${task.revisionInstructions}`
  switch (state.data.kind) {
    case 'settings': {
      if (state.data.requirements.includes(CHARACTER_SHEET_PATCH_REQUIREMENT)) {
        const core = '| 角色 | 身份 | 欲望 | 恐惧 | 缺陷 | 误读框架 | 反差 | 出场章 |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n| 林澜 | 守灯人 | 查明航标 | 船队失散 | 独自追查 | 技艺 | 话少但会留下灯 | 1 |'
        const voice = '| 角色 | 句式 | 专属词 | 称呼主角 | 自称 | 身体签 | 禁语 |\n| --- | --- | --- | --- | --- | --- | --- |\n| 林澜 | 短句，4-12 字 | 航标、雾、灯 | 我 | 我 | 按灯 | 当众示弱 |'
        return { version: 1, changes: [{ op: 'set', path: 'contentMarkdown', value: `${core}\n\n${voice}` }] }
      }
      if (task.batch === 'consistency') return { issues: [] }
      if (task.batch === 'draft' || task.batch === 'repair') {
        const codes = required(task.codes, 'codes')
        return { dimensions: codes.map(code => ({ code, body: `# ${code}\n\n本书是一部发生在虚构雾港的悬疑冒险小说。守灯人林澜在雾港追查失踪船只，以已知的航标信号寻找线索。${revision}` })) }
      }
      const dimensionCode = required(task.dimensionCode, 'dimensionCode')
      return { ...base, dimensionCode, facts: [{ id: `fixture-${dimensionCode}`, statement: `本书是一部发生在虚构雾港的悬疑冒险小说。${revision}` }], contentMarkdown: `# 雾港故事设定\n\n守灯人林澜在雾港追查失踪船只，以已知的航标信号寻找线索。${revision}` }
    }
    case 'book-outline': {
      if (state.data.requirements.includes(OUTLINE_PATCH_REQUIREMENT)) {
        return { version: 1, changes: [{ op: 'set', path: 'ending', value: '林澜留下修好的航标，船队在黎明返航。' }] }
      }
      // Versions before 7 publish a schema that requires targetWords and inject the acceptance range as a planning budget.
      const planWords = state.data.requirements.some(item => item.includes('chapter-total range'))
      return { ...base, contentMarkdown: `# 雾港航标\n\n林澜逐章查明航标的秘密，最终护送船队返航。${revision}`, ending: '林澜重燃港口灯塔，让船队安全返航。', characterArcs: [{ character: '林澜', development: '从独自怀疑转向依据证据与同伴合作。' }],
        chapters: Array.from({ length: required(task.chapterCount, 'chapterCount') }, (_, index) => ({ chapterNumber: index + 1, title: `第${index + 1}章 雾港航标`, purpose: `林澜查明第${index + 1}处航标并记录证据。`, ...(planWords ? { targetWords: 4000 } : {}), obligations: [{ id: `signal-${index + 1}`, description: `林澜查明第${index + 1}处航标并记录证据。` }] })) }
    }
    case 'chapter-outline': {
      const chapterNumber = required(task.chapterNumber, 'chapterNumber')
      if (state.data.requirements.includes(OUTLINE_PATCH_REQUIREMENT)) {
        return { version: 1, changes: [{ op: 'set', path: 'title', value: `第${chapterNumber}章 修好的航标` }] }
      }
      const obligations = required(task.obligations, 'obligations')
      const planWords = state.data.requirements.some(item => item.includes('chapter-total range'))
      // Version 20 publishes the dramatic skeleton; fill it so the host drama gate passes. Version 23 also publishes
      // the per-scene `payoff`, and the host gate rejects a chapter outline that leaves it blank. Versions 1–22 never
      // see `cliffhanger`, `valueShift` or `payoff` in their prompt and keep the strict historical scene shape.
      const v20 = state.prompt.includes('cliffhanger') || state.prompt.includes('valueShift')
      const v23 = state.prompt.includes('payoff：')
      return { ...base, chapterNumber, title: `第${chapterNumber}章 雾港航标`, ...(planWords ? { targetWords: 4000 } : {}), throughLine: `林澜走向第${chapterNumber}处航标，确认灯光信号并帮助船只返航。${revision}`, constraints: ['保持林澜已知的信息边界。'], obligations,
        ...(v20 ? { cliffhanger: '验丹簿刚翻到关键一页，门外脚步声停住，有人叫了林澜的名字。' } : {}),
        scenes: [{ id: `chapter-${chapterNumber}-scene-1`, purpose: '在雾中确认航道并记录证据。', action: obligations.map(item => item.description).join(''), obligationIds: obligations.map(item => item.id),
          ...(v20 ? { pressure: '港务长扣住验丹记录，林澜拿不到证据就交不了差。', turn: '林澜先递灯谱被驳回，改口试探又引起怀疑，事态反而更紧。', valueShift: '被堵在门外 → 借潮声换来一次登船核对的机会。' } : {}),
          ...(v23 ? { payoff: '王掌柜脸色发绿，抢着把验丹簿推过柜台，手抖得压不住封面。' } : {}) }] }
    }
    case 'body': {
      const chapterNumber = required(task.chapterNumber, 'chapterNumber')
      const sceneIds = required(task.sceneIds, 'sceneIds')
      if (sceneIds.length === 0) throw new Error('Body fixture requires an actual scene plan')
      const sentence = '林澜推开潮湿的灯塔门，却仔细辨认海面上的每一道光，确认航道安全后才向岸边的同伴发出信号。'
      const scenes = sceneIds.map((sceneId, index) => ({ sceneId, text: `林澜推开雾港的门，却在第${chapterNumber}章继续调查。\n\n${index === 0 ? required(task.obligations, 'obligations').map(item => item.description).join('') : ''}${sentence.repeat(Math.floor(80 / sceneIds.length) + (index < 80 % sceneIds.length ? 1 : 0))}林澜把确认过的航标记入日志，与同伴一起守住归航的灯光。` }))
      if (state.data.requirements.includes(BODY_PATCH_REQUIREMENT)) {
        return { version: 1, changes: scenes.map((scene, index) => ({ op: 'set', path: `scenes[${index}].text`, value: scene.text })) }
      }
      return { ...base, chapterNumber, scenes }
    }
    case 'polish': {
      // The approved draft is the first prose input; its `stored` text is the exact body artifact the host published.
      const sceneIds = required(task.sceneIds, 'sceneIds')
      const draft = [...state.sources.values()].find(item => item.kind === 'body')
      if (draft?.stored === undefined) throw new Error('Polish fixture requires its approved draft input')
      const body = StageOutputSchemas.body.parse(JSON.parse(draft.stored))
      if (body.scenes.length !== sceneIds.length || body.scenes.some((scene, index) => scene.sceneId !== sceneIds[index])) {
        throw new Error('Polish fixture scene plan differs from the approved draft')
      }
      // A deterministic marker proves which artifact continuity and application actually read, without changing the story.
      return { ...base, chapterNumber: body.chapterNumber, scenes: body.scenes.map((scene, index) => ({ sceneId: scene.sceneId, text: `${scene.text}（${POLISH_MARKER}·第${index + 1}场）` })) }
    }
    case 'review': {
      const reviewed = required(task.reviewed, 'reviewed')
      if (task.checklistItems !== undefined) return { ...base, reviewed, items: task.checklistItems.map(item => ({ id: item.id, status: 'pass' as const })) }
      const evidence = task.paragraphs !== undefined && task.paragraphs.length > 0
        ? [{ paragraphId: task.paragraphs[0]!.id, problem: '这段引文覆盖本项检查所读的候选段落。' }]
        : [{ artifactId: reviewed.artifactId, quote: quoteCandidate(source(state, reviewed.artifactId)) }]
      const checks: { category: string; summary: string; evidence: typeof evidence }[] = []
      for (const category of required(task.requiredChecks, 'requiredChecks')) {
        if (category === 'character') {
          for (const id of ['character-voice', 'character-function', 'character-arc'] as const) checks.push({ category, summary: `${id}：这段引文说明该项通过。`, evidence })
        } else checks.push({ category, summary: category === 'length' ? `宿主计数 ${task.measuredWordCount}；${task.measuredLength?.status}。` : `已读候选并完成${category}检查。`, evidence })
      }
      const issues = task.measuredLength?.blocking === true ? [{ id: 'fixture-length', severity: 'blocking', category: 'length', location: '整章', message: '宿主测得本章超出规定的章节总字数范围。', evidence }] : []
      return { ...base, reviewed, checks, issues }
    }
    case 'continuity': {
      const bodyId = required(task.bodyId, 'bodyId')
      const body = StageOutputSchemas.body.parse(JSON.parse(source(state, bodyId).text))
      const chapterNumber = required(task.chapterNumber, 'chapterNumber')
      if (body.chapterNumber !== chapterNumber) throw new Error('Continuity fixture must read this chapter body')
      const evidence = [{ artifactId: bodyId, quote: body.scenes[0]!.text.slice(0, 100) }]
      const priorSource = [...state.sources.values()].find(item => item.kind === 'continuity')
      const prior = priorSource === undefined ? null : StageOutputSchemas.continuity.parse(JSON.parse(priorSource.text))
      const inheritedTimeline = prior === null || priorSource === undefined ? [] : prior.timeline.map(event => ({ event: event.event, evidence: [{ artifactId: priorSource.artifactId, quote: event.event }] }))
      const characters = prior === null ? [] : prior.characters.filter(character => character.name !== '林澜')
      return { ...base, chapterNumber, summary: `第${chapterNumber}章结束时，林澜已核实航标并把证据写入日志。`, characters: [...characters, { name: '林澜', state: `已完成第${chapterNumber}处航标的核查，仍在雾港与同伴守灯。` }],
        timeline: [...inheritedTimeline, { event: `林澜完成第${chapterNumber}处航标调查。`, evidence }], obligations: required(task.obligations, 'obligations').map(item => ({ id: item.id, status: 'fulfilled', explanation: item.description, evidence })) }
    }
    case 'continuity-snapshot': {
      const chapterNumber = required(task.chapterNumber, 'chapterNumber')
      return { ...base, chapterNumber, characterStatus: [{ name: '林澜', status: `已完成第${chapterNumber}处航标核查。` }], unrecoveredForeshadowing: [], usedPlotBridges: [{ note: `第${chapterNumber}章使用了航标信号。` }] }
    }
  }
}

/**
 * Compose native children, real stores and deterministic model replies for the complete writing run.
 * @param options - Storage variant, page size and explicit model-response interventions.
 * @returns The parent driver, runner, service, stores, exact initial request and per-child observations.
 */
export async function useWritingFixture(options: WritingFixtureOptions = {}) {
  const stages = new Map<SessionId, ChildState>()
  // Bound once the service and novel exist; children only run after that.
  let storedText: ((id: ArtifactId) => string) | undefined
  const maxReadChars = options.maxReadChars ?? 512
  const fixture = await useStageFixture(async request => {
    if (request.purpose === 'story-writing-stage') {
      const sessionId = required(request.sessionId, 'direct generation id')
      const plain = plainProsePrompt(request)
      if (plain !== null) {
        // Version 19 body: one plain Chinese prompt, no hosted JSON copy of the inputs. Generate the same scene value as
        // the JSON channel, apply the same intervention hook, then stream scene-marked Markdown back to the host.
        const task = proseBodyTask(plain)
        const data: z.infer<typeof promptData> = { kind: 'body', novelId: novelIdSchema.parse('novel_00000000-0000-4000-8000-000000000000'), inputs: [], task: JSON.stringify(task), requirements: [] }
        const state: ChildState = {
          sessionId, data, kind: 'body', prompt: plain, task, sources: proseSources(plain),
          requestCount: 1, readPages: 0, inputIndex: 0, offset: 0, text: '', researchPhase: 0, planId: null, researchSelection: null, pending: null, nativeRejections: 0,
        }
        stages.set(sessionId, state)
        options.onChildRequest?.(state, request)
        if (options.pauseChild !== undefined) await options.pauseChild(state)
        const injected = options.injectFinish?.(state)
        if (injected !== undefined) return [{ type: 'finish' as const, reason: injected }]
        let output = generate(state)
        if (options.intervene !== undefined && state.nativeRejections === 0) output = options.intervene(state, output)
        const text = proseReply(output)
        const mid = Math.max(1, Math.ceil(text.length / 2))
        return [
          { type: 'block-start' as const, index: 0, blockType: 'text' as const },
          { type: 'text-delta' as const, index: 0, text: text.slice(0, mid) },
          { type: 'text-delta' as const, index: 0, text: text.slice(mid) },
          { type: 'finish' as const, reason: { kind: 'stop' as const } },
        ]
      }
      const prompt = promptText(request)
      const data = readTask(request)
      const hostedJson = prompt.split('\n\nHOST_INPUTS\n\n')[1]?.split('\n\nOUTPUT_SCHEMA\n\n')[0]
      if (hostedJson === undefined) throw new Error('Direct writing request has no HOST_INPUTS')
      const hosted = z.array(z.object({
        artifactId: artifactIdSchema, sha256: z.string().optional(), kind: z.enum(artifactKinds), view: z.enum(['stored', 'prose', 'feed']), text: z.string(),
      })).parse(JSON.parse(hostedJson))
      const state: ChildState = {
        sessionId, data, kind: data.kind, prompt,
        task: data.kind === 'research' || data.kind === 'research-planning' || data.kind === 'review-citation-repair' ? null : taskSchema.parse(JSON.parse(data.task)),
        sources: new Map(), requestCount: 1, readPages: 0, inputIndex: hosted.length, offset: 0, text: '', researchPhase: 0, planId: null, researchSelection: null, pending: null, nativeRejections: 0,
      }
      for (const input of hosted) {
        state.sources.set(input.artifactId, { artifactId: input.artifactId, kind: input.kind, text: input.text, view: input.view, ...(input.view === 'prose' ? { stored: required(storedText, 'stored text lookup')(input.artifactId) } : {}) })
      }
      stages.set(sessionId, state)
      options.onChildRequest?.(state, request)
      if (options.pauseChild !== undefined) await options.pauseChild(state)
      const injected = options.injectFinish?.(state)
      if (injected !== undefined) return [{ type: 'finish' as const, reason: injected }]
      let output: object
      if (state.data.kind === 'research-planning') {
        output = planningDecision(state.data.purpose, options.researchPlanning ?? 'input-only')
      } else if (state.data.kind === 'research' || state.data.kind === 'review-citation-repair') {
        throw new Error('A tool stage cannot use the direct model path')
      } else output = generate(state)
      if (options.intervene !== undefined && state.nativeRejections === 0) output = options.intervene(state, output)
      const json = JSON.stringify(output)
      const mid = Math.max(1, Math.ceil(json.length / 2))
      return [
        { type: 'block-start' as const, index: 0, blockType: 'text' as const },
        { type: 'text-delta' as const, index: 0, text: json.slice(0, mid) },
        { type: 'text-delta' as const, index: 0, text: json.slice(mid) },
        { type: 'finish' as const, reason: { kind: 'stop' as const } },
      ]
    }
    const sessionId = required(request.sessionId, 'native child Session ID')
    let state = stages.get(sessionId)
    if (state === undefined) {
      const data = readTask(request)
      state = { sessionId, data, kind: data.kind, task: data.kind === 'research' || data.kind === 'research-planning' || data.kind === 'review-citation-repair' ? null : taskSchema.parse(JSON.parse(data.task)), sources: new Map(), requestCount: 0, readPages: 0, inputIndex: 0, offset: 0, text: '', researchPhase: 0, planId: null, researchSelection: null, pending: null, nativeRejections: 0, prompt: promptText(request) }
      stages.set(sessionId, state)
    }
    state.requestCount += 1
    consume(state, request, options.correctNativeRejections === true, id => required(storedText, 'stored text lookup')(id))
    options.onChildRequest?.(state, request)
    if (options.pauseChild !== undefined) await options.pauseChild(state)
    const emit = (name: string, args: object) => {
      const callId = `${name}-${state.requestCount}`
      state.pending = { callId, name }
      return call(name, args, callId)
    }
    const ref = inputs(state)[state.inputIndex]
    if (ref !== undefined) return emit('story_read_artifact', { novelId: state.data.novelId, artifactId: ref.artifactId, offset: state.offset, limit: maxReadChars })
    if (state.data.kind === 'research-planning') {
      const output = planningDecision(state.data.purpose, options.researchPlanning ?? 'input-only')
      return emit('structured_output', options.intervene === undefined || state.nativeRejections > 0 ? output : options.intervene(state, output))
    }
    if (state.data.kind === 'research') {
      const data = state.data
      const external = isExternalResearch(state)
      if (state.researchPhase === 0) return emit('story_start_research', { novelId: data.novelId, briefArtifactId: data.briefArtifactId, requestId: data.requestId, questions: frozenQuestions(state) })
      if (state.planId === null) throw new Error('Research stage has no actual native plan')
      // An external plan performs one real native web_search before reading its recorded source index.
      if (external && state.researchPhase === 1) return emit('web_search', { queries: ['offline fixture harbor light'] })
      if (state.researchPhase === (external ? 2 : 1)) return emit('story_research_results', { novelId: data.novelId, planId: state.planId })
      if (state.researchPhase === (external ? 3 : 2)) return emit('story_complete_research', { novelId: data.novelId, planId: state.planId, requestId: data.requestId, findings: researchFindings(state) })
      if (state.researchPhase === (external ? 4 : 3)) return emit('story_get_research', { novelId: data.novelId, planId: state.planId })
      const output = { planId: state.planId }
      return emit('structured_output', options.intervene === undefined || state.nativeRejections > 0 ? output : options.intervene(state, output))
    }
    if (state.data.kind === 'review-citation-repair') {
      // Like a model copying from the reviewed candidate (the last listed input): one exact excerpt per listed item.
      const reviewed = required(state.data.inputs.at(-1), 'reviewed candidate input')
      const output = { version: 1, items: state.data.items.map(item => ({ location: item.location, evidence: [{ artifactId: reviewed.artifactId, quote: quoteCandidate(source(state, reviewed.artifactId)) }] })) }
      return emit('structured_output', options.intervene === undefined || state.nativeRejections > 0 ? output : options.intervene(state, output))
    }
    const injected = options.injectFinish?.(state)
    if (injected !== undefined) return [{ type: 'finish', reason: injected }]
    const output = generate(state)
    return emit('structured_output', options.intervene === undefined || state.nativeRejections > 0 ? output : options.intervene(state, output))
  })
  const backend = options.backend ?? 'json'
  await fixture.ctx.plugin(Storage)
  if (backend === 'json') await fixture.ctx.plugin(JsonStorage, { root: join(fixture.root, 'storage') })
  else await fixture.ctx.plugin(SqliteStorage, { path: join(fixture.root, 'storage.sqlite'), journalMode: 'wal' })
  await fixture.ctx.plugin(DomainStorage, { backend })
  await fixture.ctx.plugin(LocalFileSystem, { cwd: fixture.root })
  if (options.registerWebTools !== false) {
    await fixture.ctx.plugin(WebRuntime, { searchProvider: 'writing-fixture-search', fetchProvider: 'writing-fixture-fetch' })
    const defaultSearch: WebSearchProvider['search'] = async () => options.researchPlanning === 'external-required'
      ? { content: 'The fixture harbor light marks the channel entrance.', sources: [{ url: 'https://example.test/fixture-harbor', title: 'Fixture harbor', snippet: 'The fixture harbor light marks the channel entrance.' }], truncated: false }
      : { sources: [], truncated: false }
    fixture.ctx.effect(() => fixture.ctx.web.registerSearchProvider({ id: 'writing-fixture-search', available: () => true, search: options.webSearch ?? defaultSearch }))
    fixture.ctx.effect(() => fixture.ctx.web.registerFetchProvider({ id: 'writing-fixture-fetch', available: () => true, fetch: options.webFetch ?? (async request => ({ url: request.url, statusCode: 200, body: { kind: 'text', content: 'Offline fixture reference.' }, truncated: false })) }))
    await fixture.ctx.plugin(ToolWeb, { searchMaxQueries: 4, searchMaxResults: 8, searchTimeoutMs: 5000, fetchTimeoutMs: 5000, fetchMaxOutputChars: 10000, fetch: options.registerWebFetchTool !== false })
  }
  await fixture.ctx.plugin(Present, new Present.Config())
  await registerStageDeliveryProjection(fixture.ctx)
  // Existing runner cases complete in one pass: the outline approval pause is off unless a test asks for it.
  const executionLimits: RunExecutionLimits = { stageProvider: 'stage-spawn', maxDelegationDepth: 2, maxStageRequests: 100, stageTimeoutMs: 10_000, maxParallelStages: 2, settingsCandidateCount: 1, maxRepairAttempts: 1, minChapterWords: 3000, maxChapterWords: 5000, researchEnabled: true, researchBudgetFloor: 1, outlineReviewPause: 'none',
    // The sixth stage stays off unless a test opts in, so every existing fixture run keeps its exact stage sequence.
    polishEnabled: false, ...options.executionLimits }
  // The external planning decision spends one native web call per research child, so it keeps a budget for a full run.
  // The default decision is input-only and spends none, which keeps the call-floor cases meaningful.
  const service = await openWritingService(fixture.ctx.storageDomain, { maxArtifactBytes: 262_144, maxReadChars }, { maxResearchQuestions: 12, maxResearchCalls: options.researchPlanning === 'external-required' ? 96 : 4, maxResearchSources: 8, maxEvidenceChars: 8192, maxResearchLogEvents: 2048 }, executionLimits)
  fixture.ctx.effect(() => () => service.close())
  const runs = await openRunStore(fixture.ctx.storageDomain, { maxAttempts: 256, maxOutputBytes: options.maxOutputBytes ?? 262_144 })
  fixture.ctx.effect(() => () => runs.close())
  registerWritingTools(fixture.ctx, service, '.dsh-story')
  registerResearchTools(fixture.ctx, service)
  const runner = new WritingRunner(fixture.ctx, service, runs, executionLimits, new StageDeliveries(fixture.ctx, service, runs, '.dsh-story'), {
    allowIncompleteSettings: options.allowIncompleteSettings ?? true,
    ...(options.reuseSettingsSnapshot === undefined ? {} : { reuseSettingsSnapshot: options.reuseSettingsSnapshot }),
    ...(options.bodyPatchFallback === undefined ? {} : { bodyPatchFallback: options.bodyPatchFallback }),
    ...(options.characterSheet === undefined ? {} : { characterSheet: options.characterSheet }),
    ...(options.sceneCast === undefined ? {} : { sceneCast: options.sceneCast }),
    ...(options.openingIn50 === undefined ? {} : { openingIn50: options.openingIn50 }),
  })
  fixture.ctx.effect(() => () => runner.close())
  const workspace = await fixture.ctx.fs.resolve('.', { cwd: fixture.root })
  const actor: Actor = { sessionId: fixture.parent.session.id, workspace: workspace.displayPath }
  const novel = await service.createNovel(actor, { requestId: parseRequestId('writing-fixture-novel'), title: '雾港航标', brief: options.brief ?? '守灯人林澜在虚构雾港追查失踪船只。请完成三章故事，每章三千至五千字。' })
  storedText = id => service.getArtifact(actor, { novelId: novel.id, artifactId: id }).text
  const input: StartWritingInput = { novelId: novel.id, briefArtifactId: novel.brief.id, requestId: parseRequestId('writing-fixture-run'), settingsRoots: ['a1'], chapterCount: 3, fromChapter: 1, throughChapter: 3, mode: 'write' }
  return { ...fixture, service, runs, runner, actor, novel, input, stages: stages as ReadonlyMap<SessionId, WritingFixtureStage> }
}
