/** Per-stage reasoning effort. A child that inherits the parent session keeps whatever the session chose, including `max`. */

/** One reasoning effort the host accepts for a stage child. */
export type StageReasoningEffortValue = 'low' | 'high' | 'max'

/** Stage classes that may name their own effort. Every other stage keeps the parent session's effort. */
export const stageEffortRoles = ['planning', 'review', 'body'] as const

/** One configurable stage class. */
export type StageEffortRole = typeof stageEffortRoles[number]

/**
 * A single value applies to every stage; a map overrides one class at a time.
 * A review reads its whole input again on every paged turn, so an inherited `max` budget multiplies across turns.
 */
export type StageReasoningEffort =
  | StageReasoningEffortValue
  | { readonly planning?: StageReasoningEffortValue; readonly review?: StageReasoningEffortValue; readonly body?: StageReasoningEffortValue }

/**
 * Effort a review uses when nothing else is configured.
 * A review is the one stage that must page through every input before it can answer, so the parent's inherited
 * budget is paid once per page. Low keeps that read loop bounded; a deployment can raise it with an explicit value.
 */
export const DEFAULT_REVIEW_EFFORT: StageReasoningEffortValue = 'low'

/**
 * Resolve the effort one stage runs at.
 * @param choice - The run's recorded choice, or undefined when the deployment configured none.
 * @param role - The stage's model role. `undefined` keeps the parent session's effort.
 * @returns An explicit effort, or undefined to inherit.
 */
export function reasoningEffortFor(choice: StageReasoningEffort | undefined, role: StageEffortRole | undefined): StageReasoningEffortValue | undefined {
  if (typeof choice === 'string') return choice
  if (choice !== undefined) {
    const mapped = choice[role ?? 'review']
    if (mapped !== undefined) return mapped
  }
  return role === 'review' ? DEFAULT_REVIEW_EFFORT : undefined
}

/**
 * Effort for one replacement attempt after an unknown deadline expired.
 * Repeating the budget that just ran out would spend it again, so a review retries at the lowest effort.
 * @param base - The effort the expired attempt used, or undefined when it inherited.
 * @param role - The stage's model role.
 * @returns The effort for the replacement attempt.
 */
export function replacementEffort(base: StageReasoningEffortValue | undefined, role: StageEffortRole | undefined): StageReasoningEffortValue | undefined {
  return role === 'review' ? 'low' : base
}
