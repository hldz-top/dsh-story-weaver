/** Per-stage writing model route. `inherit` uses the parent Agent's provider and model. */
import { isDeepStrictEqual } from 'node:util'
import type { StagePromptKind } from './stage-prompts.ts'

/** Stages that can name a route. External research executes on the planning role. */
export const writingModelRoles = ['settings', 'planning', 'body', 'polish', 'review', 'continuity'] as const
/** One configurable writing-model role. */
export type WritingModelRole = typeof writingModelRoles[number]
/** An explicit host provider and model. This plugin does not choose a channel on its own. */
export interface WritingModelRoute { readonly provider: string; readonly model: string }
/** `inherit` keeps the parent route. A route names both provider and model. */
export type WritingModelChoice = 'inherit' | WritingModelRoute
/** Settings, planning, body, body polish, review and continuity each inherit unless a deployment names a route. */
export interface WritingModelMap {
  readonly settings: WritingModelChoice
  readonly planning: WritingModelChoice
  readonly body: WritingModelChoice
  readonly polish: WritingModelChoice
  readonly review: WritingModelChoice
  readonly continuity: WritingModelChoice
}

/** Every role inherits the parent Agent. */
export const inheritedWritingModel: WritingModelMap = {
  settings: 'inherit', planning: 'inherit', body: 'inherit', polish: 'inherit', review: 'inherit', continuity: 'inherit',
}

const OPENCODE = 'writingModel opencode-go is not provided by this plugin. OpenCode Go is a host subscription. Set writingModel to inherit so writing stages use the parent model and subscription.'
const INHERIT = 'writingModel must be inherit so writing stages use the configured parent model and subscription'

/**
 * Admit a plugin `writingModel` value.
 * @param value - `'inherit'`, or a map of any subset of the six stage roles.
 * @returns A complete map. Omitted roles inherit. A historical three-key map therefore gains `settings`, `polish` and
 * `continuity` as `inherit`, and a five-key map gains `polish` as `inherit`.
 */
export function normalizeWritingModel(value: unknown): WritingModelMap {
  if (value === undefined || value === 'inherit') return inheritedWritingModel
  if (value === 'opencode-go') throw new Error(OPENCODE)
  if (typeof value === 'string') throw new Error(INHERIT)
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('writingModel must be inherit or a per-stage map of settings, planning, body, polish, review and continuity')
  const record = value as Record<string, unknown>
  for (const key of Object.keys(record)) {
    if (!writingModelRoles.includes(key as WritingModelRole)) throw new Error(`writingModel has an unknown stage role: ${key}`)
  }
  return {
    settings: choice(record.settings, 'settings'),
    planning: choice(record.planning, 'planning'),
    body: choice(record.body, 'body'),
    polish: choice(record.polish, 'polish'),
    review: choice(record.review, 'review'),
    continuity: choice(record.continuity, 'continuity'),
  }
}

/**
 * Whether two stored or configured maps name the same routes.
 * Missing `settings`, `polish` and `continuity` are `inherit`, so a historical three-key run matches a
 * six-key deployment that did not add a route for those roles, and a five-key run without `polish` matches
 * an explicit `polish: 'inherit'`.
 * @param left - A run's stored map, a partial map, or undefined.
 * @param right - The other map.
 * @returns True when every role resolves to the same choice.
 */
export function equalWritingModelMaps(left: Partial<WritingModelMap> | undefined, right: Partial<WritingModelMap> | undefined): boolean {
  return isDeepStrictEqual(normalizeWritingModel(left), normalizeWritingModel(right))
}

/**
 * Which configured role executes a stage. Research planning and external research share the planning role.
 * @param kind - Stage or the local research-planning / research / citation-repair step.
 * @returns A map role, or `inherit` when the stage has no faster-or-stronger split.
 */
export function stageWritingRole(kind: StagePromptKind | 'research-planning' | 'research' | 'citation-repair'): WritingModelRole | 'inherit' {
  if (kind === 'settings') return 'settings'
  if (kind === 'book-outline' || kind === 'chapter-outline' || kind === 'continuity-snapshot' || kind === 'research-planning') return 'planning'
  if (kind === 'body') return 'body'
  if (kind === 'polish') return 'polish'
  if (kind === 'review' || kind === 'citation-repair') return 'review'
  if (kind === 'continuity') return 'continuity'
  // External research executes the same role as research planning: one host route for all planning work.
  if (kind === 'research') return 'planning'
  return 'inherit'
}

/**
 * Resolve one role against a map. A historical map that omits `settings`, `polish` or `continuity` inherits those roles.
 * @param map - Normalized or historical stage routes.
 * @param role - The stage's role, or `inherit` when the stage has none.
 * @returns The explicit route, or undefined when the child inherits the parent.
 */
export function writingModelFor(map: { readonly [Role in WritingModelRole]?: WritingModelChoice | undefined }, role: WritingModelRole | 'inherit'): WritingModelRoute | undefined {
  if (role === 'inherit') return undefined
  const selected = map[role]
  return selected === undefined || selected === 'inherit' ? undefined : selected
}

function choice(value: unknown, role: string): WritingModelChoice {
  if (value === undefined || value === 'inherit') return 'inherit'
  if (value === 'opencode-go') throw new Error(OPENCODE)
  if (typeof value === 'string') throw new Error(`writingModel.${role} must be inherit or { provider, model }`)
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`writingModel.${role} must be inherit or { provider, model }`)
  const route = value as Record<string, unknown>
  const extra = Object.keys(route).filter(key => key !== 'provider' && key !== 'model')
  if (extra.length > 0) throw new Error(`writingModel.${role} only accepts provider and model`)
  if (typeof route.provider !== 'string' || route.provider.trim().length === 0 || typeof route.model !== 'string' || route.model.trim().length === 0) {
    throw new Error(`writingModel.${role} needs a nonblank provider and model`)
  }
  return { provider: route.provider, model: route.model }
}
