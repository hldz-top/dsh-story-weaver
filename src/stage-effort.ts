/** Per-stage reasoning effort. A child that inherits the parent session keeps whatever the session chose, including `max`. */

/** Common effort ids. A host model may also advertise another non-empty id such as `minimal` or `xhigh`. */
export const STAGE_REASONING_EFFORT_VALUES = ['low', 'medium', 'high', 'max'] as const

/**
 * One reasoning effort the host accepts for a stage child.
 * `inherit` is not an effort: it is a map choice that means "do not override".
 */
export type StageReasoningEffortValue = 'minimal' | 'low' | 'medium' | 'high' | 'max' | 'xhigh' | (string & {})

/** An explicit effort, or `inherit` to follow the parent session instead of a role default. */
export type StageEffortChoice = StageReasoningEffortValue | 'inherit'

/** Stage classes that may name their own effort. Research execution keeps the parent session's effort. */
export const stageEffortRoles = ['settings', 'planning', 'body', 'polish', 'review', 'continuity'] as const

/** One configurable stage class. */
export type StageEffortRole = typeof stageEffortRoles[number]

/**
 * A single value applies to every stage; a map overrides one class at a time.
 * `inherit` in a map, especially on `review`, cancels that role's default and follows the parent session.
 * A review reads its whole input again on every paged turn, so an inherited `max` budget multiplies across turns.
 */
export type StageReasoningEffort =
  | StageReasoningEffortValue
  | 'inherit'
  | {
    readonly settings?: StageEffortChoice
    readonly planning?: StageEffortChoice
    readonly body?: StageEffortChoice
    readonly polish?: StageEffortChoice
    readonly review?: StageEffortChoice
    readonly continuity?: StageEffortChoice
  }

/**
 * Effort a review uses when nothing else is configured.
 * A review is the one stage that must page through every input before it can answer, so the parent's inherited
 * budget is paid once per page. Low keeps that read loop bounded; a deployment can raise it, or set `inherit` to follow the session.
 */
export const DEFAULT_REVIEW_EFFORT: StageReasoningEffortValue = 'low'

/**
 * Resolve the effort one stage runs at.
 * @param choice - The run's recorded choice, or undefined when the deployment configured none.
 * @param role - The stage's model role. `undefined` keeps the parent session's effort unless `choice` itself is one value.
 * @returns An explicit effort, or undefined to inherit.
 */
export function reasoningEffortFor(choice: StageReasoningEffort | { readonly [Role in StageEffortRole]?: string | undefined } | undefined, role: StageEffortRole | undefined): StageReasoningEffortValue | undefined {
  if (choice === 'inherit') return undefined
  if (typeof choice === 'string') return choice.trim().length === 0 ? fallback(role) : choice
  if (choice !== undefined && role !== undefined) {
    const mapped = choice[role]
    if (mapped === 'inherit') return undefined
    if (typeof mapped === 'string' && mapped.trim().length > 0) return mapped
  }
  return fallback(role)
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

function fallback(role: StageEffortRole | undefined): StageReasoningEffortValue | undefined {
  // Only a review has a code default. A polish child follows the model default unless the deployment selects an effort.
  return role === 'review' ? DEFAULT_REVIEW_EFFORT : undefined
}
