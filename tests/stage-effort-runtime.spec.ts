import { expect, it } from 'vitest'
import type { GenerateOptions } from '@deepseek-ai/dsh-llm'
import { useWritingFixture } from './support/writing-fixture.ts'

/** The stage a request belongs to, read from its TASK_DATA or its version-19 plain-prose brief. */
function stageOf(request: GenerateOptions): unknown {
  const marker = '\n\nTASK_DATA\n\n'
  const texts = request.messages.flatMap(message => message.content.flatMap(block => block.type === 'text' ? [block.text] : []))
  if (texts.some(text => text.includes('# 写作要求') && text.includes('=== SCENE'))) return 'body'
  const text = texts.find(item => item.includes(marker))
  if (text === undefined) return undefined
  const body = text.slice(text.indexOf(marker) + marker.length)
  const hosted = body.indexOf('\n\nHOST_INPUTS\n\n')
  return (JSON.parse(hosted < 0 ? body : body.slice(0, hosted)) as { kind?: unknown }).kind
}

it('runs a review at low effort while every other stage keeps the inherited effort', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture()
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  // Nothing was configured, so the run records no choice and leaves the default review effort in place.
  expect(fixture.runs.get(fixture.actor, outcome.value.id).executionLimits).not.toHaveProperty('stageReasoningEffort')
  const reviews = fixture.childRequests.filter(request => stageOf(request) === 'review')
  expect(reviews.length).toBeGreaterThan(0)
  expect(reviews.every(request => request.reasoningEffort === 'low')).toBe(true)
  const bodies = fixture.childRequests.filter(request => stageOf(request) === 'body')
  expect(bodies.length).toBeGreaterThan(0)
  expect(bodies.every(request => request.reasoningEffort === undefined)).toBe(true)
})

it('applies a configured map to its own stage class only', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { stageReasoningEffort: { review: 'high', body: 'max' } } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(fixture.runs.get(fixture.actor, outcome.value.id).executionLimits.stageReasoningEffort).toEqual({ review: 'high', body: 'max' })
  const reviews = fixture.childRequests.filter(request => stageOf(request) === 'review')
  expect(reviews.length).toBeGreaterThan(0)
  expect(reviews.every(request => request.reasoningEffort === 'high')).toBe(true)
  const bodies = fixture.childRequests.filter(request => stageOf(request) === 'body')
  expect(bodies.length).toBeGreaterThan(0)
  expect(bodies.every(request => request.reasoningEffort === 'max')).toBe(true)
})
