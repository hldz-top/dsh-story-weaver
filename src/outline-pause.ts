/**
 * Browser-safe outline approval policy.
 *
 * Kept in its own module with no imports so the Host store, the plugin config, the tools and the Client settings page
 * all read one value list: `src/client/*` must stay free of Node-only modules, and a duplicated literal would let the
 * settings page save a value the store refuses.
 */

/** Every outline checkpoint a run may pause at after the outline passed system review. */
export const OUTLINE_REVIEW_PAUSE_VALUES = ['book-outline', 'chapter-outline', 'none'] as const
/** One outline checkpoint policy: pause after the book outline, after each chapter-outline batch, or never. */
export type OutlineReviewPause = typeof OUTLINE_REVIEW_PAUSE_VALUES[number]
