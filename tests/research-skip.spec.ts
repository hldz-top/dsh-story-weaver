/** Research is off unless enabled, and a low remaining call budget skips it without failing settings. With research on, settings official retrieval still runs; with it off, no official web call runs. */
import { expect, it } from 'vitest'
import type { GenerateOptions } from '@deepseek-ai/dsh-llm'
import { WebError } from '@deepseek-ai/dsh-web'
import { useWritingFixture } from './support/writing-fixture.ts'

const harborSearch = async () => ({
  content: 'A harbor light marks the channel.',
  sources: [{ url: 'https://example.test/harbor', title: 'Harbor', snippet: 'The stone mole shelters the channel.' }],
  truncated: false,
})

async function runSkipped(options: Parameters<typeof useWritingFixture>[0] = {}) {
  const official: string[] = []
  const fixture = await useWritingFixture(options)
  fixture.ctx.on('tools/execute', (exec, next) => {
    if (exec.name === 'web_search' || exec.name === 'web_fetch') official.push(`${exec.name}:${JSON.stringify(exec.arguments)}`)
    return next()
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  return { fixture, run: outcome.value, official }
}

function promptText(request: GenerateOptions): string {
  return request.messages.flatMap(message => message.content.flatMap(block => block.type === 'text' ? [block.text] : [])).join('\n')
}

function settingsPrompt(fixture: Awaited<ReturnType<typeof useWritingFixture>>): string {
  const settings = [...fixture.stages.values()].find(stage => stage.kind === 'settings')
  const request = fixture.childRequests.find(item => item.sessionId === settings?.sessionId)
  return request === undefined ? '' : promptText(request)
}

function expectNoResearchChildren(fixture: Awaited<ReturnType<typeof useWritingFixture>>): void {
  expect([...fixture.stages.values()].some(stage => stage.kind === 'research' || stage.kind === 'research-planning')).toBe(false)
}

function expectSettingsOnlyRetrieval(fixture: Awaited<ReturnType<typeof useWritingFixture>>, official: readonly string[]): void {
  const searches = official.filter(call => call.startsWith('web_search:'))
  expect(searches.length).toBeGreaterThan(0)
  expect(searches.every(call => call.includes('Settings for'))).toBe(true)
  for (const request of fixture.childRequests) {
    const text = promptText(request)
    if (text.includes('officialRetrieval')) expect(text).toContain('"kind": "settings"')
  }
}

it('completes a chapter with research disabled and makes no official web call', async () => {
  const { fixture, run, official } = await runSkipped({ executionLimits: { researchEnabled: false }, webSearch: harborSearch })
  expect(run.status).toBe('completed')
  expect(run.error).toBeNull()
  expectNoResearchChildren(fixture)
  expect(official).toEqual([])
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.some(item => item.dimensionCode === 'a1' && !item.stale)).toBe(true)
  const research = fixture.service.listResearch(fixture.actor, fixture.novel.id)
  expect(research.length).toBeGreaterThan(0)
  expect(research.every(plan => plan.outcome === 'not-needed' && plan.reservedCalls.length === 0)).toBe(true)
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
  expect(settingsPrompt(fixture)).not.toContain('officialRetrieval')
  expect([...fixture.stages.values()].some(stage => stage.kind === 'book-outline')).toBe(true)
  expect([...fixture.stages.values()].some(stage => stage.kind === 'chapter-outline')).toBe(true)
  expect([...fixture.stages.values()].some(stage => stage.kind === 'body')).toBe(true)
})

it('skips research below the call-budget floor and still passes official settings text to the candidate', async () => {
  const { fixture, run, official } = await runSkipped({ executionLimits: { researchEnabled: true, researchBudgetFloor: 5 }, webSearch: harborSearch })
  expect(run.status).toBe('completed')
  expectNoResearchChildren(fixture)
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.length).toBeGreaterThan(0)
  expectSettingsOnlyRetrieval(fixture, official)
  expect(settingsPrompt(fixture)).toContain('The stone mole shelters the channel.')
})

it.each([
  ['provider unavailable', () => { throw new WebError('no usable web provider is registered', 'WEB_PROVIDER_UNAVAILABLE') }],
  ['quota billing', () => { throw new Error('HTTP 402 quota exceeded for this billing account') }],
  ['endpoint 404', () => { throw new Error('POST https://api.deepseek.com/v1/tools/fetch returned 404') }],
] as const)('makes no official call and completes when research is disabled and the provider is %s', async (_label, search) => {
  const { fixture, run, official } = await runSkipped({ executionLimits: { researchEnabled: false }, webSearch: search })
  expect(run.status).toBe('completed')
  expect(run.error).toBeNull()
  expectNoResearchChildren(fixture)
  expect(official).toEqual([])
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.some(item => item.dimensionCode === 'a1' && !item.stale)).toBe(true)
  expect(settingsPrompt(fixture)).not.toContain('officialRetrieval')
})

it('completes when research is disabled and official web tools are not registered', async () => {
  const { fixture, run, official } = await runSkipped({ executionLimits: { researchEnabled: false }, registerWebTools: false })
  expect(run.status).toBe('completed')
  expect(run.error).toBeNull()
  expectNoResearchChildren(fixture)
  expect(official).toEqual([])
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.some(item => item.dimensionCode === 'a1' && !item.stale)).toBe(true)
  expect(settingsPrompt(fixture)).not.toContain('officialRetrieval')
})

it('does not fail settings when research is disabled and the web provider would fail non-quotatically', async () => {
  const { fixture, run, official } = await runSkipped({ executionLimits: { researchEnabled: false }, webSearch: async () => { throw new Error('socket hang up') } })
  expect(run.status).toBe('completed')
  expect(run.error).toBeNull()
  expectNoResearchChildren(fixture)
  expect(official).toEqual([])
  expect(run.attempts.some(attempt => attempt.key === 'settings/batch/a1/draft' && attempt.status === 'succeeded')).toBe(true)
  expect(settingsPrompt(fixture)).not.toContain('officialRetrieval')
})
