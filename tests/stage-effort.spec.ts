import { describe, expect, it } from 'vitest'
import { DEFAULT_REVIEW_EFFORT, reasoningEffortFor, replacementEffort } from '../src/stage-effort.ts'

describe('stage reasoning effort', () => {
  it('keeps the parent effort for a stage class nobody configured', () => {
    expect(reasoningEffortFor(undefined, 'body')).toBeUndefined()
    expect(reasoningEffortFor(undefined, 'planning')).toBeUndefined()
    expect(reasoningEffortFor(undefined, undefined)).toBeUndefined()
  })

  it('runs a review at low effort unless the deployment says otherwise', () => {
    expect(reasoningEffortFor(undefined, 'review')).toBe(DEFAULT_REVIEW_EFFORT)
    expect(DEFAULT_REVIEW_EFFORT).toBe('low')
  })

  it('applies one configured value to every stage class', () => {
    for (const role of ['planning', 'review', 'body'] as const) expect(reasoningEffortFor('high', role)).toBe('high')
    expect(reasoningEffortFor('max', undefined)).toBe('max')
  })

  it('overrides one class at a time and leaves the rest on their defaults', () => {
    expect(reasoningEffortFor({ body: 'max' }, 'body')).toBe('max')
    expect(reasoningEffortFor({ body: 'max' }, 'review')).toBe('low')
    expect(reasoningEffortFor({ review: 'high' }, 'review')).toBe('high')
    expect(reasoningEffortFor({ planning: 'high' }, 'body')).toBeUndefined()
  })

  it('retries an expired review at low effort instead of repeating the spent budget', () => {
    expect(replacementEffort('max', 'review')).toBe('low')
    expect(replacementEffort(undefined, 'review')).toBe('low')
    // A body or planning deadline keeps its effort: the deadline is the budget, not the reasoning.
    expect(replacementEffort('high', 'body')).toBe('high')
    expect(replacementEffort(undefined, 'planning')).toBeUndefined()
  })
})
