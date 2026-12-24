/**
 * Browser-safe outline approval policy.
 *
 * Kept in its own module with no imports so the Host store, the plugin config, the tools and the Client settings page
 * all read one value list: `src/client/*` must stay free of Node-only modules, and a duplicated literal would let the
 * settings page save a value the store refuses.
 */

/** Every approval policy a new run may capture. `none` never pauses; `all` pauses at each checkpoint in order. */
export const OUTLINE_REVIEW_PAUSE_VALUES = ['all', 'settings', 'book-outline', 'chapter-outline', 'none'] as const
/** One approval policy: pause at every checkpoint, at one named checkpoint, or never. */
export type OutlineReviewPause = typeof OUTLINE_REVIEW_PAUSE_VALUES[number]
/** Checkpoints a run can wait on. `none` is a policy, not a checkpoint. */
export const APPROVAL_CHECKPOINT_VALUES = ['settings', 'book-outline', 'chapter-outline'] as const
/** One checkpoint a paused run can wait on after that stage passed system review. */
export type ApprovalCheckpoint = typeof APPROVAL_CHECKPOINT_VALUES[number]

/**
 * @param policy - The pause policy captured on a run. A missing historical value is normalized by the caller.
 * @param checkpoint - The checkpoint the runner just finished.
 * @returns Whether this policy stops at that checkpoint. `all` stops at each of the three; `none` stops at none.
 */
export function pausePolicyIncludes(policy: OutlineReviewPause, checkpoint: ApprovalCheckpoint): boolean {
  if (policy === 'none') return false
  if (policy === 'all') return true
  return policy === checkpoint
}
