/**
 * Browser-safe chapter-rhythm presets.
 *
 * Kept in its own module with no imports so the Host store, the plugin config, the tools and a later Client settings
 * page all read one value list. `custom` means the run keeps the manually configured word bounds.
 */

/** Every rhythm a new run may capture. `custom` does not replace the manual word bounds. */
export const PACING_PRESET_VALUES = ['fast-payoff', 'concept-serial', 'suspense-drama', 'custom'] as const
/** One chapter-rhythm preset. */
export type PacingPreset = typeof PACING_PRESET_VALUES[number]
/** Plugin default for a new run. A stored run that never recorded a preset is not given this value. */
export const DEFAULT_PACING_PRESET: PacingPreset = 'concept-serial'

/** Recommended Story-counted chapter bounds. `custom` is absent so the caller keeps the manual bounds. */
export const PACING_PRESET_WORD_RANGES: { readonly [Preset in PacingPreset]: { readonly minChapterWords: number; readonly maxChapterWords: number } | undefined } = {
  'fast-payoff': { minChapterWords: 2200, maxChapterWords: 3000 },
  'concept-serial': { minChapterWords: 2600, maxChapterWords: 3800 },
  'suspense-drama': { minChapterWords: 3000, maxChapterWords: 5000 },
  custom: undefined,
}

/** @param value - Untrusted config, tool or stored value. @returns Whether it is one supported rhythm preset. */
export function isPacingPreset(value: unknown): value is PacingPreset {
  return typeof value === 'string' && (PACING_PRESET_VALUES as readonly string[]).includes(value)
}
