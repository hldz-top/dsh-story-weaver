/** Research is off unless enabled, and a low remaining call budget skips it without failing settings. With research on, settings official retrieval still runs; with it off, no official web call runs. */
import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { createUserMessage, type GenerateOptions, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { WebError } from '@deepseek-ai/dsh-web'
import { parseRequestId } from '../src/contracts.ts'
import type { RunId, WritingRun } from '../src/run-store.ts'
import { call, ScriptedModel, stop } from './support/model.ts'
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

/** A resumed run inherits this Session's route for its children, but only this Session's own turns use the tool script. */
class CrossSessionModel extends ScriptedModel {
  constructor(private readonly own: SessionId, private readonly stages: ScriptedModel,
    reply: (request: GenerateOptions, index: number) => StreamChunk[] | Promise<StreamChunk[]>) {
    super(reply)
  }
  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    yield* options.sessionId === this.own ? super.stream(options) : this.stages.stream(options)
  }
}

function fulfilled<T>(outcome: PromiseSettledResult<T>): T {
  if (outcome.status === 'rejected') throw outcome.reason
  return outcome.value
}

async function resumeInAnotherSession(fixture: Awaited<ReturnType<typeof useWritingFixture>>, runId: RunId): Promise<WritingRun> {
  let outcome: PromiseSettledResult<WritingRun> | undefined
  const sessionId = SessionId(randomUUID())
  const model = new CrossSessionModel(sessionId, fixture.model, (_request, index) => index === 0 ? call('resume_story_fixture', {}) : stop())
  fixture.ctx.effect(() => fixture.ctx.llm.registerAdapter(['story-resume-fixture'], model))
  fixture.ctx.effect(() => fixture.ctx.tools.register(defineTool({
    name: 'resume_story_fixture', description: 'Resume a retained writing run from this Session.', parameters: {},
    output: { schema: { type: 'boolean' }, render: () => [{ type: 'text', text: 'Writing run resumed.' }] },
    isConcurrencySafe: () => false,
    async execute(_args, exec) {
      const [settled] = await Promise.allSettled([fixture.runner.resume(exec, runId, true)])
      outcome = settled
      if (settled.status === 'rejected') throw settled.reason
      return true
    },
  })))
  const handle = await fixture.ctx.agents.create({ sessionId, meta: { cwd: fixture.root }, agentOptions: { provider: 'story-resume-fixture', model: 'deterministic' } })
  try {
    handle.agent.followup(createUserMessage({ content: [{ type: 'text', text: 'Resume the stopped writing run.' }], source: { kind: 'user' } }))
    await handle.agent.whenIdle()
    if (outcome === undefined) throw new Error('The resume tool did not settle')
    return fulfilled(outcome)
  } finally { await handle.dispose() }
}

it('reuses one not-needed research plan when a stopped run resumes from a different Session', async () => {
  const bodyEntered = Promise.withResolvers<void>()
  let observeBody = true
  const fixture = await useWritingFixture({ maxReadChars: 8192, executionLimits: { researchEnabled: false }, webSearch: harborSearch, onChildRequest(stage) {
    if (observeBody && stage.kind === 'body') bodyEntered.resolve()
  } })
  const input = { ...fixture.input, chapterCount: 1, throughChapter: 1 }
  const stopped = fulfilled(await fixture.run(async exec => {
    const running = fixture.runner.start(exec, input)
    await Promise.race([bodyEntered.promise, running.then(result => { throw new Error(`Writing finished before its body barrier: ${result.error}`) })])
    observeBody = false
    const run = fixture.runs.list(fixture.actor, fixture.novel.id)[0]
    if (run === undefined) throw new Error('Writing run was not persisted before its body')
    const settled = await fixture.runner.stop(exec, run.id)
    expect(await running).toEqual(settled)
    return settled
  }))
  expect(stopped.status).toBe('stopped')
  // The body candidate never produced a durable output, so the resume needs explicit retry permission.
  expect(stopped.attempts.some(attempt => attempt.status === 'unknown')).toBe(true)
  const recorded = fixture.service.listResearch(fixture.actor, fixture.novel.id)
  expect(recorded.length).toBeGreaterThan(0)
  expect(recorded.every(plan => plan.outcome === 'not-needed' && plan.result !== null)).toBe(true)
  const plans = recorded.map(plan => ({ planId: plan.planId, resultId: plan.result!.id }))
  const resumed = await resumeInAnotherSession(fixture, stopped.id)
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('completed')
  // Replaying the recorded not-needed plan keeps the same research evidence the stopped stage prompt already named,
  // so prepareAttempt does not see a different prompt under the same stage key.
  const after = fixture.service.listResearch(fixture.actor, fixture.novel.id).map(plan => ({ planId: plan.planId, resultId: plan.result!.id }))
  expect(after.slice(0, plans.length)).toEqual(plans)
  // Only the continuity stage that had not run before the stop may record a genuinely new plan.
  expect(after).toHaveLength(plans.length + 1)
  expect(new Set(after.map(plan => plan.planId)).size).toBe(after.length)
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
  expect(fixture.ctx.agents.list()).toEqual([fixture.parent])
  // A different Session reusing the requestId with different content or a different brief is still a conflict.
  const requestId = parseRequestId('cross-session-research')
  const request = { novelId: fixture.novel.id, briefArtifactId: fixture.novel.brief.id, requestId }
  await fixture.service.recordInputOnlyResearch({ ...fixture.actor, sessionId: SessionId('cross-session-a') }, { ...request, reason: 'The fictional premise already resolves this question.' })
  await expect(fixture.service.recordInputOnlyResearch({ ...fixture.actor, sessionId: SessionId('cross-session-b') }, { ...request, reason: 'A different conclusion is a conflict.' })).rejects.toMatchObject({ code: 'request-conflict' })
  const revised = await fixture.service.saveBrief(fixture.actor, { novelId: fixture.novel.id, requestId: parseRequestId('cross-session-brief'),
    expectedRevision: fixture.service.getNovel(fixture.actor, fixture.novel.id).revision, text: '守灯人林澜在虚构雾港追查失踪船只。' })
  await expect(fixture.service.recordInputOnlyResearch({ ...fixture.actor, sessionId: SessionId('cross-session-c') },
    { novelId: fixture.novel.id, briefArtifactId: revised.brief.id, requestId, reason: 'The fictional premise already resolves this question.' })).rejects.toMatchObject({ code: 'request-conflict' })
})
