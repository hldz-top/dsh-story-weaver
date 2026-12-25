/** DSH entry point for independent novel-writing capabilities. */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-storage-domain'
import type {} from '@deepseek-ai/dsh-fs'
import type {} from '@deepseek-ai/dsh-tools'
import { openWritingService, type WritingService } from './service.ts'
import { registerWritingTools } from './tools.ts'
import { registerResearchTools } from './research-tools.ts'
import { openRunStore, OUTLINE_REVIEW_PAUSE_VALUES, type OutlineReviewPause, type RunExecutionLimits } from './run-store.ts'
import { isPacingPreset, type PacingPreset } from './pacing-preset.ts'
import type { StageReasoningEffort } from './stage-effort.ts'
import { WritingRunner } from './writing-runner.ts'
import { registerRunTools } from './run-tools.ts'
import { StageDeliveries, registerStageDeliveryProjection } from './stage-deliveries.ts'
import type { ResearchLimits } from './contracts.ts'
import { onQuoteRepair } from './evidence-quote.ts'
import { assertVerifiedDshHost, resolvedSubagentPackageVersion } from './host-contract.ts'
import { AI_TONE_REPAIR_FLOORS, type AiToneRepairFloor } from './ai-tone.ts'
import { inheritedWritingModel, normalizeWritingModel } from './writing-model.ts'

export { openWritingService, WritingService } from './service.ts'
export * from './contracts.ts'
export type { ResearchSelection, ResearchSelectedFinding, ResearchSourcePage, IndexedResearchObservation, SelectedResearchObservation } from './research-selection.ts'
export { synthesizeInputOnlyResearch } from './research-stage.ts'
export type { InputOnlyResearchPlan, InputOnlyResearchSynthesis } from './research-stage.ts'
export { assembleTieredMemory, DEFAULT_ARCHIVE_CHARS, DEFAULT_RECENT_CHAPTERS, isHardContract, MAX_ARCHIVE_LINE_CHARS } from './memory-budget.ts'
export type { TieredMemory, TieredMemoryOptions, TieredMemorySnapshot, TieredMemoryStats } from './memory-budget.ts'
export type * from './settings.ts'
export type * from './manuscript.ts'
export { WritingRunner, effectiveOutlinePause, effectivePacingPreset, effectivePolishEnabled } from './writing-runner.ts'
export { StageDeliveries, registerStageDeliveryProjection } from './stage-deliveries.ts'
export { openRunStore, APPROVAL_CHECKPOINT_VALUES, OUTLINE_REVIEW_PAUSE_VALUES, PACING_PRESET_VALUES } from './run-store.ts'
export { POLISH_WORD_DRIFT_RATIO, POLISH_WORD_GROWTH_RATIO, scanAiTone, validatePolishedBody } from './body-polish.ts'
export type { PolishGuardrailInput, PolishGuardrailResult } from './body-polish.ts'
export { DEFAULT_PACING_PRESET, PACING_PRESET_WORD_RANGES, isPacingPreset } from './pacing-preset.ts'
export type { PacingPreset } from './pacing-preset.ts'
export { pausePolicyIncludes } from './outline-pause.ts'
export { STORY_WORKFLOW_GUIDANCE } from './workflow-guidance.ts'
export type { ApprovalCheckpoint, OutlineReviewPause } from './outline-pause.ts'
export type * from './run-store.ts'
export { appendPacingAdvisory, chapterPacingAdvisory, diagnoseNovelPacing, pacingGrade } from './platform-diagnostics.ts'
export type * from './platform-diagnostics.ts'

declare module '@deepseek-ai/cordis' {
  interface Context { story: WritingService; storyRunner: WritingRunner }
}

/** Explicit size bounds and a Session-relative directory for version previews. */
export interface Config extends ResearchLimits, Omit<RunExecutionLimits, 'writingModel'> {
  maxRunAttempts: number
  maxArtifactBytes: number
  maxReadChars: number
  /** Slash-separated relative directory; empty, dot and parent segments are invalid. */
  previewDirectory: string
  /** Operator-only: skip the required-settings gate for smoke tests. Not a tool argument. Default false. */
  allowIncompleteSettings: boolean
  /** Skip settings on a new run when a stored snapshot has the same brief text and roots. Default true. */
  reuseSettingsSnapshot: boolean
  /** Operator-only: register story_settings_import. Enable only for an import, then turn it off. Default false: the tool is absent from the tool schema. */
  allowSettingsImport: boolean
  /** Body reviews on prompt versions 5 and 6 turn AI-tone findings quoting the body into blocking issues. Prompt version 7 records the same switch and reports a density grade instead of blocking. Frozen into each new run. Default true. */
  aiToneBlocking: boolean
  /**
   * Recorded on prompt version 11 runs. Default false. Chapter metrics stay advisory while this is false.
   * The flag is kept so a later change can promote a metric to a hard gate without inventing a new switch.
   * This version does not treat metric values as a veto.
   */
  metricsBlocking: boolean
  /**
   * Version 15 foreshadowing ledger on continuity. Default true. Not stored on the run and not a field of story_writing.json.
   * False keeps the version-14 continuity prompt and schema. A rejected plant list does not fail the chapter.
   */
  plantLedger: boolean
  /**
   * Version 15 hook rotation. Default true. Not stored on the run and not a field of story_writing.json.
   * A repeated hookType fails the outline round inside the existing repair budget.
   */
  hookRotation: boolean
  /**
   * Version 15 chapter-1 opening check. Default true. Not stored on the run.
   * A miss on an otherwise clean chapter is an advisory reminder. It does not start a repair or fail the chapter.
   */
  openingIn50: boolean
  /**
   * Parse e5/e6 character cards on prompt version 15. Default true. Not stored on the run and not a field of story_writing.json.
   * A malformed card is rejected. The settings budget patches that dimension's text and does not regenerate the document.
   * Exhausting the budget fails settings. The broken card is not stored as free text.
   */
  characterSheet: boolean
  /** Maximum characters in one e5 or e6 dimension. Default 12. Not stored on the run. */
  maxCharacters: number
  /**
   * Version 15 scene cast fields. Default true. Not stored on the run and not a field of story_writing.json.
   * False omits cast, pov and misread from the chapter-outline schema and prompt.
   * A viewpoint outside the cast, or a misread outside 利益, 礼法, 逻辑, 技艺, 生计, and 其它, fails the outline round.
   * Unknown cast names are counted and do not fail the outline unless strictCast is on. The same frame on every scene is advisory.
   */
  sceneCast: boolean
  /** Reject a cast name that is not on the character card. Default false. Not stored on the run. */
  strictCast: boolean
  /** Inject present-character cards into the body task. Default true. Not stored on the run. */
  castInjection: boolean
  /** Han-character budget of those cards. Default 1200. Not stored on the run. */
  maxCastCardChars: number
  /**
   * Version 15 character review and metrics. Default true. Not stored on the run and not a field of story_writing.json.
   * False keeps the version-14 review prompt and schema. Metrics never block a chapter.
   */
  characterReview: boolean
  /**
   * After two consecutive rejections of an admitted body patch, ask once for the complete chapter.
   * Default false. The patch is retried once with the error either way. False keeps the admitted body and does not ask for /full.
   * Not stored on the run. Prompt versions 10–14 keep their prompt bytes; a resume on those versions follows this switch.
   */
  bodyPatchFallback: boolean
  /**
   * Lowest AI-tone grade a poison repair will touch on prompt version 13. `heavy` repairs only heavy poisons; a notice
   * is recorded and a hint is ignored. Frozen into each new version-13 run. Default `heavy`. It does not fail a chapter.
   */
  aiToneRepairFloor: AiToneRepairFloor
  /**
   * Writing-stage model route. `inherit` uses the parent Agent's configured model and subscription for every stage.
   * A map names settings, planning, body, polish, review and continuity. Omitted roles inherit. A role names a host
   * provider and model from the host's own catalog; research planning and external research follow the planning role.
   * A plain string other than `inherit` is rejected: a route needs both a provider and a model.
   */
  writingModel: string | {
    settings?: 'inherit' | { provider: string; model: string }
    planning?: 'inherit' | { provider: string; model: string }
    review?: 'inherit' | { provider: string; model: string }
    body?: 'inherit' | { provider: string; model: string }
    polish?: 'inherit' | { provider: string; model: string }
    continuity?: 'inherit' | { provider: string; model: string }
  }
  /**
   * When false, research planning and research children do not run and the settings stage makes no official
   * web_search / web_fetch call either. Default false. A run stored before this switch existed keeps researching.
   */
  researchEnabled: boolean
  /**
   * Skip research planning and research children when remaining native web-call slots are below this floor. Default 1.
   * With researchEnabled on, settings official retrieval still runs, because web_search alone is enough there.
   */
  researchBudgetFloor: number
  /**
   * Reasoning effort for stage children: one non-blank value for every stage, or a map of settings, planning, body,
   * polish, review and continuity.
   * `inherit` follows the parent session and, on review, cancels the default low effort.
   * Omitted, a review runs at low effort, a polish child follows the model default, and every other stage inherits the
   * parent Agent's effort.
   */
  stageReasoningEffort?: StageReasoningEffort
  /**
   * Chapter-rhythm preset for a new run. Default `concept-serial`. `custom` keeps the manual word bounds.
   * Frozen into each new run. A stored run without the field is `custom` and is not silently given a preset.
   * A single tool call may override it with `pacingPreset` on `story_write` / `story_update`. The recommended
   * word ranges live in {@link PACING_PRESET_WORD_RANGES}; this version records the choice and does not rewrite
   * `minChapterWords` / `maxChapterWords`.
   */
  pacingPreset: PacingPreset
  /**
   * Where a new run pauses for the author. Default `all`: settings and characters, then the book outline, then each
   * chapter-outline batch. `settings`, `book-outline` and `chapter-outline` pause at that one checkpoint. `none`
   * writes straight through. Frozen into each new run; a stored run without the field never pauses.
   */
  outlineReviewPause: OutlineReviewPause
  /**
   * Run the optional sixth writing stage on new runs. Default true: a chapter whose body passed system review is
   * polished before continuity extraction and application. Frozen into each new run; a stored run without the field
   * never polishes, so an upgrade does not change how an existing run writes. A single tool call may override it with
   * `polishEnabled` on `story_write` / `story_update`.
   */
  polishEnabled: boolean
}

/** A host effort id. Blank and whitespace-only text are not selectable. */
const effortId = z.string().pattern(/\S/)

const configSchema = z.object({
  stageProvider: z.string().default('spawn'),
  maxDelegationDepth: z.number().default(2),
  maxStageRequests: z.number().default(96),
  stageTimeoutMs: z.number().default(600_000).volatile(),
  /**
   * Omit to keep the default: a review runs at low effort and every other stage inherits. A review child at the
   * parent's maximum effort can deliberate past its deadline while paging through its inputs.
   * A non-blank string, including `inherit` and a host-declared effort id, is admitted. Blank text is not.
   */
  stageReasoningEffort: z.union([
    effortId,
    z.object({
      settings: effortId.required(false), planning: effortId.required(false), body: effortId.required(false),
      polish: effortId.required(false),
      review: effortId.required(false), continuity: effortId.required(false),
    }),
  ]).required(false).volatile() as unknown as z<StageReasoningEffort>,
  /**
   * Replacements after the first attempt. The default 2 is the cap for settings, outlines, continuity, snapshots, reviews and research.
   * A manuscript body candidate receives one more round, so the default body cap is 3. Zero turns repair off for every class, including the body.
   */
  maxRepairAttempts: z.number().default(2).volatile(),
  maxParallelStages: z.number().default(3).volatile(),
  /**
   * How many comparison drafts a new settings batch captures. The default 1 keeps a single draft.
   * A resumed per-dimension run still generates this many candidates on each dimension's first pass.
   * Layer width is maxParallelStages and does not read this value.
   */
  settingsCandidateCount: z.number().default(1),
  maxRunAttempts: z.number().default(512),
  minChapterWords: z.number().default(3000).volatile(),
  maxChapterWords: z.number().default(5000).volatile(),
  maxArtifactBytes: z.number().default(1_048_576),
  maxReadChars: z.number().default(4096),
  previewDirectory: z.string().default('.dsh-story').volatile(),
  allowIncompleteSettings: z.boolean().default(false),
  reuseSettingsSnapshot: z.boolean().default(true).volatile(),
  allowSettingsImport: z.boolean().default(false),
  aiToneBlocking: z.boolean().default(true).volatile(),
  metricsBlocking: z.boolean().default(false),
  plantLedger: z.boolean().default(true).volatile(),
  hookRotation: z.boolean().default(true).volatile(),
  openingIn50: z.boolean().default(true).volatile(),
  characterSheet: z.boolean().default(true).volatile(),
  maxCharacters: z.number().default(12),
  sceneCast: z.boolean().default(true).volatile(),
  strictCast: z.boolean().default(false),
  castInjection: z.boolean().default(true),
  maxCastCardChars: z.number().default(1200),
  characterReview: z.boolean().default(true).volatile(),
  bodyPatchFallback: z.boolean().default(false).volatile(),
  aiToneRepairFloor: z.union([z.const('hint'), z.const('notice'), z.const('heavy')]).default('heavy').volatile(),
  writingModel: z.any().default('inherit').volatile(),
  researchEnabled: z.boolean().default(false).volatile(),
  pacingPreset: z.union([z.const('fast-payoff'), z.const('concept-serial'), z.const('suspense-drama'), z.const('custom')]).default('concept-serial').volatile(),
  outlineReviewPause: z.union([z.const('all'), z.const('settings'), z.const('book-outline'), z.const('chapter-outline'), z.const('none')]).default('all').volatile(),
  polishEnabled: z.boolean().default(true).volatile(),
  researchBudgetFloor: z.number().default(1),
  maxResearchQuestions: z.number().default(12),
  maxResearchCalls: z.number().default(12),
  maxResearchSources: z.number().default(24),
  maxEvidenceChars: z.number().default(16_000),
  maxResearchLogEvents: z.number().default(2048),
})

/** Constructor output stays plain for existing callers. Host validation keeps volatile references so settings edits apply live. */
export const Config: z<Config> = publishConfig(configSchema)

export const name = 'dsh-story-weaver'
export const inject = ['storageDomain', 'tools', 'fs', 'llm', 'subagents', 'sessions', 'sessionPersistence', 'sessionProjections']

/**
 * Mount one writing service and its tools on the existing DSH capabilities.
 * @param ctx - Plugin scope owning service and tool lifetimes.
 * @param config - Validated deployment limits and relative preview directory.
 * @returns After the durable service is opened and all tools are registered.
 */
export async function apply(ctx: Context, config: Config): Promise<void> {
  const initial = readConfig(config)
  if (unsafePreviewDirectory(initial.previewDirectory)) throw new Error('previewDirectory must be a normalized relative directory with nonempty path segments')
  const settingsCandidateCount = initial.settingsCandidateCount ?? 1
  for (const [name, value] of Object.entries({ maxDelegationDepth: initial.maxDelegationDepth, maxStageRequests: initial.maxStageRequests,
    stageTimeoutMs: initial.stageTimeoutMs, maxParallelStages: initial.maxParallelStages, maxRunAttempts: initial.maxRunAttempts,
    settingsCandidateCount })) {
    if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a finite positive integer`)
  }
  if (!Number.isSafeInteger(initial.maxRepairAttempts) || initial.maxRepairAttempts < 0) throw new Error('maxRepairAttempts must be a finite nonnegative integer')
  if (initial.stageTimeoutMs > 2_147_483_647) throw new Error('stageTimeoutMs exceeds the supported timer range')
  if (typeof initial.aiToneBlocking !== 'boolean') throw new Error('aiToneBlocking must be a boolean')
  if (typeof initial.metricsBlocking !== 'boolean') throw new Error('metricsBlocking must be a boolean')
  if (typeof initial.plantLedger !== 'boolean') throw new Error('plantLedger must be a boolean')
  if (typeof initial.hookRotation !== 'boolean') throw new Error('hookRotation must be a boolean')
  if (typeof initial.openingIn50 !== 'boolean') throw new Error('openingIn50 must be a boolean')
  if (typeof initial.characterSheet !== 'boolean') throw new Error('characterSheet must be a boolean')
  if (!Number.isSafeInteger(initial.maxCharacters) || initial.maxCharacters < 1) throw new Error('maxCharacters must be a finite positive integer')
  if (typeof initial.sceneCast !== 'boolean') throw new Error('sceneCast must be a boolean')
  if (typeof initial.strictCast !== 'boolean') throw new Error('strictCast must be a boolean')
  if (typeof initial.castInjection !== 'boolean') throw new Error('castInjection must be a boolean')
  if (!Number.isSafeInteger(initial.maxCastCardChars) || initial.maxCastCardChars < 1) throw new Error('maxCastCardChars must be a finite positive integer')
  if (typeof initial.characterReview !== 'boolean') throw new Error('characterReview must be a boolean')
  if (typeof initial.bodyPatchFallback !== 'boolean') throw new Error('bodyPatchFallback must be a boolean')
  if (!AI_TONE_REPAIR_FLOORS.includes(initial.aiToneRepairFloor)) throw new Error('aiToneRepairFloor must be hint, notice, or heavy')
  if (typeof initial.reuseSettingsSnapshot !== 'boolean') throw new Error('reuseSettingsSnapshot must be a boolean')
  if (initial.stageProvider.trim().length === 0) throw new Error('stageProvider must name a configured native in-process spawn provider')
  assertStageReasoningEffort(initial.stageReasoningEffort)
  normalizeWritingModel(initial.writingModel)
  if (!Number.isSafeInteger(initial.researchBudgetFloor) || initial.researchBudgetFloor < 0) throw new Error('researchBudgetFloor must be a finite nonnegative integer')
  if (typeof initial.researchEnabled !== 'boolean') throw new Error('researchEnabled must be a boolean')
  if (!isPacingPreset(initial.pacingPreset)) throw new Error('pacingPreset must be fast-payoff, concept-serial, suspense-drama, or custom')
  if (!OUTLINE_REVIEW_PAUSE_VALUES.includes(initial.outlineReviewPause)) throw new Error('outlineReviewPause must be all, settings, book-outline, chapter-outline, or none')
  if (typeof initial.polishEnabled !== 'boolean') throw new Error('polishEnabled must be a boolean')
  assertVerifiedDshHost(resolvedSubagentPackageVersion(), ctx.get('subagents'), ctx.get('agents'))
  registerSettingsPresentation(ctx)
  const logger = ctx.logger('dsh-story')
  const executionLimits = liveExecutionLimits(config, logger)
  const manuscriptLimits = liveView(() => ({ minChapterWords: executionLimits.minChapterWords, maxChapterWords: executionLimits.maxChapterWords }))
  let previewDirectory = initial.previewDirectory
  const previewDirectoryOf = () => {
    const next = readConfig(config).previewDirectory
    if (!unsafePreviewDirectory(next)) previewDirectory = next
    return previewDirectory
  }
  const researchLimits: ResearchLimits = {
    maxResearchQuestions: initial.maxResearchQuestions,
    maxResearchCalls: initial.maxResearchCalls,
    maxResearchSources: initial.maxResearchSources,
    maxEvidenceChars: initial.maxEvidenceChars,
    maxResearchLogEvents: initial.maxResearchLogEvents,
  }
  const service = await openWritingService(ctx.storageDomain, { maxArtifactBytes: initial.maxArtifactBytes, maxReadChars: initial.maxReadChars }, researchLimits, manuscriptLimits)
  const stopQuoteLog = onQuoteRepair(repair => logger.info('evidence quote %s: %s', repair.kind, JSON.stringify({
    declared: repair.declared.artifactId, admitted: repair.admitted.map(item => item.artifactId), distance: repair.distance,
    from: [...repair.declared.quote].slice(0, 80).join(''), to: repair.admitted.map(item => [...item.quote].slice(0, 80).join('')) })))
  ctx.effect(() => stopQuoteLog)
  let runs: Awaited<ReturnType<typeof openRunStore>> | undefined
  let runner: WritingRunner | undefined
  let deliveryProjection: Awaited<ReturnType<typeof registerStageDeliveryProjection>> | undefined
  ctx.effect(() => async () => {
    const failures: unknown[] = []
    for (const owner of [runner, runs, service]) {
      if (owner === undefined) continue
      try { await owner.close() }
      catch (cause) { failures.push(cause) }
    }
    try { await deliveryProjection?.dispose() }
    catch (cause) { failures.push(cause) }
    if (failures.length > 0) throw new AggregateError(failures, 'Writing plugin shutdown could not complete')
  })
  runs = await openRunStore(ctx.storageDomain, { maxAttempts: initial.maxRunAttempts, maxOutputBytes: initial.maxArtifactBytes })
  deliveryProjection = await registerStageDeliveryProjection(ctx)
  const optionsOf = () => readConfig(config)
  runner = new WritingRunner(ctx, service, runs, executionLimits, new StageDeliveries(ctx, service, runs, previewDirectoryOf), {
    logger,
    get allowIncompleteSettings() { return optionsOf().allowIncompleteSettings },
    get reuseSettingsSnapshot() { return optionsOf().reuseSettingsSnapshot },
    get bodyPatchFallback() { return optionsOf().bodyPatchFallback },
    get plantLedger() { return optionsOf().plantLedger },
    get hookRotation() { return optionsOf().hookRotation },
    get openingIn50() { return optionsOf().openingIn50 },
    get characterSheet() { return optionsOf().characterSheet },
    get maxCharacters() { return optionsOf().maxCharacters },
    get sceneCast() { return optionsOf().sceneCast },
    get strictCast() { return optionsOf().strictCast },
    get castInjection() { return optionsOf().castInjection },
    get maxCastCardChars() { return optionsOf().maxCastCardChars },
    get characterReview() { return optionsOf().characterReview },
  })
  ctx.provide('story', service)
  ctx.provide('storyRunner', runner)
  registerWritingTools(ctx, service, previewDirectoryOf)
  registerResearchTools(ctx, service)
  registerRunTools(ctx, service, runner, { allowSettingsImport: initial.allowSettingsImport })
}

/** Shared with the writing service so a live bounds proxy is stored instead of copied. */
const liveConfig = Symbol.for('dsh-story.live-config')
const volatileWrite = Symbol.for('cosmokit.volatile.write')

function readLive<T>(value: T): T {
  if (typeof value === 'object' && value !== null && volatileWrite in value) {
    const read = (value as { get?: () => T }).get
    if (typeof read === 'function') return readLive(read())
  }
  return value
}

function readConfig(config: Config): Config {
  const value: Record<string, unknown> = {}
  for (const key of Object.keys(config)) value[key] = readLive(config[key as keyof Config])
  return value as unknown as Config
}

function assertStageReasoningEffort(value: StageReasoningEffort | undefined): void {
  if (value === undefined) return
  if (typeof value === 'string') {
    if (value.trim().length === 0) throw new Error('stageReasoningEffort must be a non-blank string')
    return
  }
  for (const [role, effort] of Object.entries(value)) {
    if (typeof effort !== 'string' || effort.trim().length === 0) throw new Error(`stageReasoningEffort.${role} must be a non-blank string`)
  }
}

/** Host logger surface a refused live setting is reported to. */
interface LiveConfigLogger { warn(message: string, ...args: readonly unknown[]): void }

function admittedPacingPreset(value: PacingPreset): PacingPreset {
  if (!isPacingPreset(value)) throw new Error('pacingPreset must be fast-payoff, concept-serial, suspense-drama, or custom')
  return value
}

function admittedOutlinePause(value: OutlineReviewPause): OutlineReviewPause {
  if (!OUTLINE_REVIEW_PAUSE_VALUES.includes(value)) throw new Error('outlineReviewPause must be all, settings, book-outline, chapter-outline, or none')
  return value
}

/** Every limit that is read as-is, without the two live-parsed route fields. */
function scalarExecutionLimits(config: Config): Omit<RunExecutionLimits, 'writingModel' | 'stageReasoningEffort'> {
  return {
    stageProvider: config.stageProvider, maxDelegationDepth: config.maxDelegationDepth,
    maxStageRequests: config.maxStageRequests, stageTimeoutMs: config.stageTimeoutMs, maxRepairAttempts: config.maxRepairAttempts,
    maxParallelStages: config.maxParallelStages, settingsCandidateCount: config.settingsCandidateCount ?? 1,
    minChapterWords: config.minChapterWords, maxChapterWords: config.maxChapterWords,
    aiToneBlocking: config.aiToneBlocking, metricsBlocking: config.metricsBlocking, aiToneRepairFloor: config.aiToneRepairFloor,
    researchEnabled: config.researchEnabled, outlineReviewPause: admittedOutlinePause(config.outlineReviewPause), pacingPreset: admittedPacingPreset(config.pacingPreset), researchBudgetFloor: config.researchBudgetFloor,
    polishEnabled: config.polishEnabled,
  }
}

function executionLimitsOf(config: Config): RunExecutionLimits {
  const effort = config.stageReasoningEffort
  assertStageReasoningEffort(effort)
  return {
    ...scalarExecutionLimits(config),
    ...(effort === undefined ? {} : { stageReasoningEffort: effort }),
    writingModel: normalizeWritingModel(config.writingModel),
  }
}

/**
 * Live limits for a mounted plugin. Each volatile setting is parsed on its own, so one invalid value neither
 * discards an unrelated update (a new per-stage model map would silently stay on the previous route) nor
 * disappears without a warning: a refused value is logged and its previous value stays in force.
 * @param config - The running plugin config, whose volatile fields hold live references.
 * @param logger - Host logger for a refused live value.
 * @returns Limits that read the current config on every property access.
 */
function liveExecutionLimits(config: Config, logger: LiveConfigLogger): RunExecutionLimits {
  let last = executionLimitsOf(readConfig(config))
  return liveView(() => {
    const raw = readConfig(config)
    // The model map is always complete: a new per-stage route applies to the next stage immediately.
    const writingModel = liveSetting('writingModel', logger, () => normalizeWritingModel(raw.writingModel), last.writingModel ?? inheritedWritingModel)
    const effort = raw.stageReasoningEffort
    const stageReasoningEffort = liveSetting('stageReasoningEffort', logger, () => {
      assertStageReasoningEffort(effort)
      return effort
    }, last.stageReasoningEffort)
    // An inverted range is one invalid pair: keep both previous bounds instead of applying half of it.
    const bounded = raw.minChapterWords > raw.maxChapterWords
    if (bounded) logger.warn('live minChapterWords %d exceeds maxChapterWords %d; keeping the previous chapter bounds %d-%d', raw.minChapterWords, raw.maxChapterWords, last.minChapterWords, last.maxChapterWords)
    const next: RunExecutionLimits = {
      ...scalarExecutionLimits(bounded ? { ...raw, minChapterWords: last.minChapterWords, maxChapterWords: last.maxChapterWords } : raw),
      ...(stageReasoningEffort === undefined ? {} : { stageReasoningEffort }),
      writingModel,
    }
    last = next
    return next
  })
}

/**
 * Read one live configuration field, keeping the value already in force when the new one is refused.
 * @param field - Config key, named in the warning.
 * @param logger - Host logger. A refused live value is never a silent fallback.
 * @param read - Parses the current value; throws when it is invalid.
 * @param previous - The value in force before this read.
 * @returns The parsed value, or the previous one.
 */
function liveSetting<T>(field: string, logger: LiveConfigLogger, read: () => T, previous: T): T {
  try { return read() }
  catch (cause) {
    logger.warn('live %s was refused and the previous value stays in force: %s', field, cause instanceof Error ? cause.message : String(cause))
    return previous
  }
}

function liveView<T extends object>(read: () => T): T {
  return new Proxy({ [liveConfig]: true } as T, {
    get(_target, prop) {
      if (prop === liveConfig) return true
      return read()[prop as keyof T]
    },
    has(_target, prop) {
      if (prop === liveConfig) return true
      return Object.hasOwn(read(), prop)
    },
    ownKeys() { return Reflect.ownKeys(read()) },
    getOwnPropertyDescriptor(_target, prop) {
      if (prop === liveConfig) return { configurable: true, enumerable: false, writable: false, value: true }
      const current = read()
      if (!Object.hasOwn(current, prop)) return undefined
      return { configurable: true, enumerable: true, writable: false, value: current[prop as keyof T] }
    },
  })
}

/**
 * Tell a present Settings service not to auto-build a page for this plugin.
 * Settings is not a required inject: a host without dsh-settings, and the standalone tests, keep running.
 * A late-loading service is picked up by an optional child. The policy is attached to this plugin fiber.
 */
function registerSettingsPresentation(ctx: Context): void {
  const settingsService = ctx.get('settings') as { configure?: (presentation: { auto?: boolean }, owner?: typeof ctx.fiber) => () => void } | undefined
  if (settingsService?.configure !== undefined) {
    ctx.effect(() => settingsService.configure?.({ auto: false }, ctx.fiber) ?? (() => {}))
    return
  }
  ctx.inject(['settings'], child => {
    child.effect(() => {
      const service = child.get('settings') as { configure?: (presentation: { auto?: boolean }, owner?: typeof ctx.fiber) => () => void } | undefined
      return service?.configure?.({ auto: false }, ctx.fiber) ?? (() => {})
    })
  })
}

function publishConfig(schema: z): z<Config> {
  return new Proxy(schema, {
    construct(target, args) { return unwrapConfig(Reflect.construct(target, args)) as object },
    apply(target, thisArg, args) { return unwrapConfig(Reflect.apply(target, thisArg, args)) },
    get(target, prop, receiver) {
      if (prop === '~standard') {
        const standard = Reflect.get(target, prop, receiver) as { validate: (data: unknown) => unknown }
        return { ...standard, validate: (data: unknown) => standard.validate(data) }
      }
      const value: unknown = Reflect.get(target, prop, receiver)
      return typeof value === 'function' ? value.bind(target) : value
    },
  }) as z<Config>
}

function unwrapConfig(value: unknown): unknown {
  if (typeof value === 'object' && value !== null && volatileWrite in value) {
    const read = (value as { get?: () => unknown }).get
    if (typeof read === 'function') return unwrapConfig(read())
  }
  if (Array.isArray(value)) return value.map(item => unwrapConfig(item))
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, unwrapConfig(child)]))
  }
  return value
}

function unsafePreviewDirectory(directory: string): boolean {
  // oxlint-disable-next-line no-control-regex -- Configured filesystem directories cannot contain NUL or control characters.
  return /[\\:\u0000-\u001f\u007f]/.test(directory)
    || directory.split('/').some(segment => segment.length === 0 || segment === '.' || segment === '..' || segment.trim() !== segment)
}
