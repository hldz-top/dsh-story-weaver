/** Pure settings draft, catalog linkage and atomic configForms operations. No React. */
import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import { OUTLINE_REVIEW_PAUSE_VALUES, type OutlineReviewPause } from '../outline-pause.ts'
import { DEFAULT_PACING_PRESET, isPacingPreset, PACING_PRESET_WORD_RANGES, type PacingPreset } from '../pacing-preset.ts'

/** Writing stages the settings page can route independently, including the optional body-polish stage. */
export const SETTINGS_STAGE_ROLES = ['settings', 'planning', 'body', 'polish', 'review', 'continuity'] as const
/** One settings-page stage. */
export type SettingsStageRole = typeof SETTINGS_STAGE_ROLES[number]
/** Follow the current session, or name both halves of a host route. */
export type StoryModelRoute = 'inherit' | { readonly provider: string; readonly model: string }
/** One editable snapshot of the panel. `default` effort means “do not write an override”. */
export interface StorySettingsDraft {
  readonly models: { readonly [Role in SettingsStageRole]: StoryModelRoute }
  readonly efforts: { readonly [Role in SettingsStageRole]: string }
  readonly minChapterWords: number
  readonly maxChapterWords: number
  readonly stageTimeoutMinutes: number
  readonly maxRepairAttempts: number
  readonly maxParallelStages: number
  /** Where a new run pauses for the author. Default `all`: settings, book outline, then chapter outlines. */
  readonly outlineReviewPause: OutlineReviewPause
  /** Chapter-rhythm preset. `custom` keeps the manual word bounds. */
  readonly pacingPreset: PacingPreset
  /** Run the optional sixth stage on new runs. Default true. */
  readonly polishEnabled: boolean
  readonly aiToneRepairFloor: 'hint' | 'notice' | 'heavy'
  readonly aiToneBlocking: boolean
  readonly researchEnabled: boolean
  readonly reuseSettingsSnapshot: boolean
  readonly plantLedger: boolean
  readonly hookRotation: boolean
  readonly openingIn50: boolean
  readonly characterSheet: boolean
  readonly sceneCast: boolean
  readonly characterReview: boolean
  readonly bodyPatchFallback: boolean
  readonly previewDirectory: string
}
/** One advertised reasoning effort. A string id is accepted for tests and older catalogs. */
export type StoryCatalogEffort = string | { readonly id: string; readonly name?: string }
/** One model row the settings page can offer. */
export interface StoryCatalogModel {
  readonly id: string
  readonly name?: string
  readonly reasoning?: { readonly efforts?: readonly StoryCatalogEffort[]; readonly defaultEffort?: string }
}
/** Provider groups returned by the host model catalog, structurally. */
export interface StoryModelCatalog {
  readonly groups: readonly { readonly id: string; readonly name?: string; readonly models: readonly StoryCatalogModel[] }[]
}
/** Why the effort control is disabled. */
export type EffortDisabledReason = 'inherit' | 'unsupported' | 'unavailable'
/** Whether a role may choose an effort, and which ids the control may offer. */
export interface EffortAvailability {
  readonly supported: boolean
  readonly reason?: EffortDisabledReason
  readonly options: readonly string[]
  readonly labels?: Readonly<Record<string, string>>
  readonly defaultLabel?: string
}

const MODEL_KEY_SEPARATOR = '\u0000'
const REPAIR_FLOORS = ['hint', 'notice', 'heavy'] as const
const MANAGED_FIELDS = [
  'writingModel', 'stageReasoningEffort', 'minChapterWords', 'maxChapterWords', 'stageTimeoutMs',
  'maxRepairAttempts', 'maxParallelStages', 'outlineReviewPause', 'pacingPreset', 'polishEnabled', 'aiToneRepairFloor', 'aiToneBlocking', 'researchEnabled',
  'reuseSettingsSnapshot', 'plantLedger', 'hookRotation', 'openingIn50', 'characterSheet', 'sceneCast',
  'characterReview', 'bodyPatchFallback', 'previewDirectory',
] as const

function inheritedModels(): StorySettingsDraft['models'] {
  return { settings: 'inherit', planning: 'inherit', body: 'inherit', polish: 'inherit', review: 'inherit', continuity: 'inherit' }
}

function defaultEfforts(): StorySettingsDraft['efforts'] {
  return { settings: 'default', planning: 'default', body: 'default', polish: 'default', review: 'default', continuity: 'default' }
}

/** Plugin defaults. Effort `default` is not written; review then keeps its code default of low. */
export const DEFAULT_STORY_SETTINGS: StorySettingsDraft = {
  models: inheritedModels(),
  efforts: defaultEfforts(),
  minChapterWords: 3000,
  maxChapterWords: 5000,
  stageTimeoutMinutes: 10,
  maxRepairAttempts: 2,
  maxParallelStages: 3,
  outlineReviewPause: 'all',
  pacingPreset: DEFAULT_PACING_PRESET,
  polishEnabled: true,
  aiToneRepairFloor: 'heavy',
  aiToneBlocking: true,
  researchEnabled: false,
  reuseSettingsSnapshot: true,
  plantLedger: true,
  hookRotation: true,
  openingIn50: true,
  characterSheet: true,
  sceneCast: true,
  characterReview: true,
  bodyPatchFallback: false,
  previewDirectory: '.dsh-story',
}

/**
 * Read a settings snapshot without throwing on historical or partial documents.
 * A single effort string applies to every role. Milliseconds become whole minutes.
 * @param raw - `ConfigFormSnapshot.value`, or anything the host echoed.
 * @returns A complete draft. Invalid fragments fall back to the plugin default.
 */
export function draftFromConfig(raw: unknown): StorySettingsDraft {
  const record = isRecord(raw) ? raw : {}
  return {
    models: modelsFrom(record.writingModel),
    efforts: effortsFrom(record.stageReasoningEffort),
    minChapterWords: finiteOr(record.minChapterWords, DEFAULT_STORY_SETTINGS.minChapterWords),
    maxChapterWords: finiteOr(record.maxChapterWords, DEFAULT_STORY_SETTINGS.maxChapterWords),
    stageTimeoutMinutes: timeoutMinutes(record.stageTimeoutMs),
    maxRepairAttempts: finiteOr(record.maxRepairAttempts, DEFAULT_STORY_SETTINGS.maxRepairAttempts),
    maxParallelStages: finiteOr(record.maxParallelStages, DEFAULT_STORY_SETTINGS.maxParallelStages),
    outlineReviewPause: outlineReviewPauseOf(record.outlineReviewPause),
    pacingPreset: pacingPresetOf(record.pacingPreset),
    polishEnabled: booleanOr(record.polishEnabled, true),
    aiToneRepairFloor: REPAIR_FLOORS.includes(record.aiToneRepairFloor as typeof REPAIR_FLOORS[number]) ? record.aiToneRepairFloor as StorySettingsDraft['aiToneRepairFloor'] : 'heavy',
    aiToneBlocking: booleanOr(record.aiToneBlocking, true),
    researchEnabled: booleanOr(record.researchEnabled, false),
    reuseSettingsSnapshot: booleanOr(record.reuseSettingsSnapshot, true),
    plantLedger: booleanOr(record.plantLedger, true),
    hookRotation: booleanOr(record.hookRotation, true),
    openingIn50: booleanOr(record.openingIn50, true),
    characterSheet: booleanOr(record.characterSheet, true),
    sceneCast: booleanOr(record.sceneCast, true),
    characterReview: booleanOr(record.characterReview, true),
    bodyPatchFallback: booleanOr(record.bodyPatchFallback, false),
    previewDirectory: typeof record.previewDirectory === 'string' ? record.previewDirectory : DEFAULT_STORY_SETTINGS.previewDirectory,
  }
}

/** Encode a route so a provider or model that contains `/` or `:` cannot be split apart later. */
export function modelSelectionKey(route: StoryModelRoute): string {
  return route === 'inherit' ? 'inherit' : `${route.provider}${MODEL_KEY_SEPARATOR}${route.model}`
}

/**
 * Decode a selection key.
 * @param key - `inherit`, or provider and model joined by a NUL separator.
 * @returns The route.
 */
export function parseModelSelectionKey(key: string): StoryModelRoute {
  if (key === 'inherit') return 'inherit'
  const split = key.indexOf(MODEL_KEY_SEPARATOR)
  if (split <= 0 || split === key.length - 1) throw new Error('invalid model selection')
  return { provider: key.slice(0, split), model: key.slice(split + 1) }
}

/**
 * Efforts the control may offer for one route, read from the selected model's own catalog entry.
 * A route that follows the session, an unknown model, or a model without reasoning metadata disables the control,
 * so a save can never ask for an effort the selected model does not advertise.
 * @param _role - Stage being edited. Copy is presentation only; the catalog decides the options.
 * @param route - Selected route. `inherit` never consults the catalog.
 * @param catalog - Host catalog, or undefined when it has not loaded.
 * @returns Dynamic options, optional model-declared labels, and whether the control is enabled.
 */
export function availableEffortsForRole(_role: SettingsStageRole, route: StoryModelRoute, catalog: StoryModelCatalog | undefined): EffortAvailability {
  if (route === 'inherit') return { supported: false, reason: 'inherit', options: ['default'] }
  const model = findModel(catalog, route)
  if (model === undefined) return { supported: false, reason: 'unavailable', options: ['default'] }
  const sources = model.reasoning?.efforts ?? []
  const efforts = sources.flatMap(effort => {
    const id = effortId(effort)
    return id === undefined ? [] : [id]
  })
  if (model.reasoning === undefined || efforts.length === 0) return { supported: false, reason: 'unsupported', options: ['default'] }
  const labels: Record<string, string> = {}
  for (const id of efforts) {
    const name = effortName(sources, id)
    if (name !== undefined) labels[id] = name
  }
  const declaredDefault = model.reasoning.defaultEffort
  const defaultLabel = declaredDefault === undefined || declaredDefault.trim().length === 0
    ? undefined
    : effortName(sources, declaredDefault) ?? declaredDefault
  return { supported: true, options: ['default', ...efforts], labels, ...(defaultLabel === undefined ? {} : { defaultLabel }) }
}

/**
 * Reject a draft the host would refuse or that cannot describe a chapter.
 * @param draft - The editor's current values.
 * @returns A locale key, or null when the draft can be saved.
 */
export function validateStorySettingsDraft(draft: StorySettingsDraft): string | null {
  if (!positiveInteger(draft.minChapterWords) || !positiveInteger(draft.maxChapterWords) || draft.minChapterWords > draft.maxChapterWords) return 'settings.error.words'
  if (!Number.isSafeInteger(draft.stageTimeoutMinutes) || draft.stageTimeoutMinutes < 1 || draft.stageTimeoutMinutes > 60) return 'settings.error.timeout'
  if (!Number.isSafeInteger(draft.maxRepairAttempts) || draft.maxRepairAttempts < 0 || draft.maxRepairAttempts > 10) return 'settings.error.repair'
  if (!Number.isSafeInteger(draft.maxParallelStages) || draft.maxParallelStages < 1 || draft.maxParallelStages > 10) return 'settings.error.parallel'
  if (!isOutlineReviewPause(draft.outlineReviewPause)) return 'settings.error.outlineReviewPause'
  if (!isPacingPreset(draft.pacingPreset)) return 'settings.error.pacingPreset'
  if (unsafePreviewDirectory(draft.previewDirectory)) return 'settings.error.directory'
  return null
}

/** @param draft - Edited values. @param base - Values last accepted from the host. @returns Whether a save would change anything. */
export function isDraftDirty(draft: StorySettingsDraft, base: StorySettingsDraft): boolean {
  return JSON.stringify(normalizeDraft(draft)) !== JSON.stringify(normalizeDraft(base))
}

/**
 * Atomic writes for fields that differ. An all-inherit model map and an all-default effort map are cleared.
 * A role that follows the session never keeps an explicit effort, so a stale override cannot survive a save.
 * @param draft - Values to persist.
 * @param base - Values already accepted.
 * @returns Ordered set and unset operations. Empty when the draft matches the accepted document.
 */
export function buildSettingsMutationOps(draft: StorySettingsDraft, base: StorySettingsDraft): SettingsPathOpView[] {
  const ops: SettingsPathOpView[] = []
  const draftEfforts = effectiveEfforts(draft)
  if (!modelsEqual(draft.models, base.models)) {
    ops.push(allInherit(draft.models) ? { op: 'unset', path: ['writingModel'] } : { op: 'set', path: ['writingModel'], value: writingModelValue(draft.models) })
  }
  if (!effortsEqual(draftEfforts, base.efforts)) {
    // Compare against the stored document, not its effective view, so a stale override on a follow-session role is cleared.
    ops.push(allDefault(draftEfforts) ? { op: 'unset', path: ['stageReasoningEffort'] } : { op: 'set', path: ['stageReasoningEffort'], value: effortValue(draftEfforts) })
  }
  const scalars: [keyof StorySettingsDraft, string, unknown][] = [
    ['minChapterWords', 'minChapterWords', draft.minChapterWords],
    ['maxChapterWords', 'maxChapterWords', draft.maxChapterWords],
    ['stageTimeoutMinutes', 'stageTimeoutMs', Math.round(draft.stageTimeoutMinutes * 60_000)],
    ['maxRepairAttempts', 'maxRepairAttempts', draft.maxRepairAttempts],
    ['maxParallelStages', 'maxParallelStages', draft.maxParallelStages],
    ['outlineReviewPause', 'outlineReviewPause', draft.outlineReviewPause],
    ['pacingPreset', 'pacingPreset', draft.pacingPreset],
    ['polishEnabled', 'polishEnabled', draft.polishEnabled],
    ['aiToneRepairFloor', 'aiToneRepairFloor', draft.aiToneRepairFloor],
    ['aiToneBlocking', 'aiToneBlocking', draft.aiToneBlocking],
    ['researchEnabled', 'researchEnabled', draft.researchEnabled],
    ['reuseSettingsSnapshot', 'reuseSettingsSnapshot', draft.reuseSettingsSnapshot],
    ['plantLedger', 'plantLedger', draft.plantLedger],
    ['hookRotation', 'hookRotation', draft.hookRotation],
    ['openingIn50', 'openingIn50', draft.openingIn50],
    ['characterSheet', 'characterSheet', draft.characterSheet],
    ['sceneCast', 'sceneCast', draft.sceneCast],
    ['characterReview', 'characterReview', draft.characterReview],
    ['bodyPatchFallback', 'bodyPatchFallback', draft.bodyPatchFallback],
    ['previewDirectory', 'previewDirectory', draft.previewDirectory],
  ]
  for (const [draftKey, path, value] of scalars) {
    const baseValue = draftKey === 'stageTimeoutMinutes' ? Math.round(base.stageTimeoutMinutes * 60_000) : base[draftKey]
    if (baseValue !== value) ops.push({ op: 'set', path: [path], value: value as string | number | boolean })
  }
  return ops
}

/** Clear every field this panel owns so the host composition defaults return. */
export function buildResetSettingsOps(): SettingsPathOpView[] {
  return MANAGED_FIELDS.map(field => ({ op: 'unset', path: [field] }))
}

/**
 * Switch the rhythm preset and, for a named platform rhythm, fill its recommended chapter bounds.
 * `custom` only records the preset so a hand-tuned range survives.
 * @param draft - The editor's current values.
 * @param preset - The rhythm the author just chose.
 * @returns The next draft. Word bounds change only when the preset publishes a range.
 */
export function applyPacingPreset(draft: StorySettingsDraft, preset: PacingPreset): StorySettingsDraft {
  const range = PACING_PRESET_WORD_RANGES[preset]
  if (range === undefined) return { ...draft, pacingPreset: preset }
  return { ...draft, pacingPreset: preset, minChapterWords: range.minChapterWords, maxChapterWords: range.maxChapterWords }
}

function modelsFrom(value: unknown): StorySettingsDraft['models'] {
  const models = inheritedModels()
  if (value === undefined || value === 'inherit' || !isRecord(value)) return models
  const next = { ...models }
  for (const role of SETTINGS_STAGE_ROLES) {
    const choice = value[role]
    if (choice === undefined || choice === 'inherit') continue
    if (!isRecord(choice) || typeof choice.provider !== 'string' || choice.provider.trim().length === 0 || typeof choice.model !== 'string' || choice.model.trim().length === 0) continue
    next[role] = { provider: choice.provider, model: choice.model }
  }
  return next
}

function effortsFrom(value: unknown): StorySettingsDraft['efforts'] {
  if (typeof value === 'string' && value.trim().length > 0) {
    return { settings: value, planning: value, body: value, polish: value, review: value, continuity: value }
  }
  const efforts = defaultEfforts()
  if (!isRecord(value)) return efforts
  const next = { ...efforts }
  for (const role of SETTINGS_STAGE_ROLES) {
    const choice = value[role]
    if (typeof choice === 'string' && choice.trim().length > 0) next[role] = choice
  }
  return next
}

/** @param value - Untrusted stored policy. @returns It when it is one supported checkpoint policy, otherwise the plugin default. */
function outlineReviewPauseOf(value: unknown): OutlineReviewPause {
  return isOutlineReviewPause(value) ? value : DEFAULT_STORY_SETTINGS.outlineReviewPause
}

/** @param value - Untrusted stored rhythm. @returns It when it is one supported preset, otherwise the plugin default. */
function pacingPresetOf(value: unknown): PacingPreset {
  return isPacingPreset(value) ? value : DEFAULT_PACING_PRESET
}

/** @param value - Untrusted value. @returns Whether it is one supported outline checkpoint policy. */
function isOutlineReviewPause(value: unknown): value is OutlineReviewPause {
  return typeof value === 'string' && (OUTLINE_REVIEW_PAUSE_VALUES as readonly string[]).includes(value)
}

function findModel(catalog: StoryModelCatalog | undefined, route: { provider: string; model: string }): StoryCatalogModel | undefined {
  return catalog?.groups.find(group => group.id === route.provider)?.models.find(model => model.id === route.model)
}

function effortId(effort: StoryCatalogEffort): string | undefined {
  if (typeof effort === 'string') return effort.trim().length === 0 ? undefined : effort
  return effort.id.trim().length === 0 ? undefined : effort.id
}

function effortName(efforts: readonly StoryCatalogEffort[], id: string): string | undefined {
  for (const effort of efforts) {
    if (typeof effort !== 'string' && effort.id === id && effort.name !== undefined && effort.name.trim().length > 0) return effort.name
  }
  return undefined
}

function modelsEqual(left: StorySettingsDraft['models'], right: StorySettingsDraft['models']): boolean {
  return SETTINGS_STAGE_ROLES.every(role => modelSelectionKey(left[role]) === modelSelectionKey(right[role]))
}

function effortsEqual(left: StorySettingsDraft['efforts'], right: StorySettingsDraft['efforts']): boolean {
  return SETTINGS_STAGE_ROLES.every(role => left[role] === right[role])
}

function allInherit(models: StorySettingsDraft['models']): boolean {
  return SETTINGS_STAGE_ROLES.every(role => models[role] === 'inherit')
}

function allDefault(efforts: StorySettingsDraft['efforts']): boolean {
  return SETTINGS_STAGE_ROLES.every(role => efforts[role] === 'default')
}

function writingModelValue(models: StorySettingsDraft['models']): Record<string, string | { provider: string; model: string }> {
  return Object.fromEntries(SETTINGS_STAGE_ROLES.map(role => {
    const route = models[role]
    return [role, route === 'inherit' ? 'inherit' : { provider: route.provider, model: route.model }]
  }))
}

function effortValue(efforts: StorySettingsDraft['efforts']): string | Record<string, string> {
  const explicit = SETTINGS_STAGE_ROLES.filter(role => efforts[role] !== 'default')
  const first = efforts[explicit[0] ?? 'review'] ?? 'low'
  if (explicit.length === SETTINGS_STAGE_ROLES.length && SETTINGS_STAGE_ROLES.every(role => efforts[role] === first)) return first
  return Object.fromEntries(explicit.map(role => [role, efforts[role]]))
}

function normalizeDraft(draft: StorySettingsDraft): StorySettingsDraft {
  return { ...draft, models: { ...draft.models }, efforts: effectiveEfforts(draft) }
}

/** A role that follows the session always means the model default, whatever a legacy document stored. */
function effectiveEfforts(draft: StorySettingsDraft): StorySettingsDraft['efforts'] {
  const efforts = { ...draft.efforts }
  for (const role of SETTINGS_STAGE_ROLES) {
    if (draft.models[role] === 'inherit') efforts[role] = 'default'
  }
  return efforts
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function timeoutMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_STORY_SETTINGS.stageTimeoutMinutes
  return Math.round(value / 60_000)
}

function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1
}

function unsafePreviewDirectory(directory: string): boolean {
  // oxlint-disable-next-line no-control-regex -- A preview directory is a relative path, not a host path with control characters.
  return /[\\:\u0000-\u001f\u007f]/.test(directory)
    || directory.split('/').some(segment => segment.length === 0 || segment === '.' || segment === '..' || segment.trim() !== segment)
}
