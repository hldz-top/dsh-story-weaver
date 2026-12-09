/** A role names any host provider and model; research follows the planning route. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { archiveFilename } from '../src/archive-html.ts'
import { equalWritingModelMaps, normalizeWritingModel, stageWritingRole } from '../src/writing-model.ts'
import { resolveArchiveModelLabel } from '../src/writing-runner.ts'
import { useWritingFixture } from './support/writing-fixture.ts'

it('admits any host provider and model route while a plain string shorthand stays invalid', () => {
  // OpenCode Go is a host subscription: a route selected from the host catalog is the host's decision, not this plugin's.
  expect(normalizeWritingModel({ review: { provider: 'opencode-go', model: 'fast' } })).toEqual({
    settings: 'inherit', planning: 'inherit', body: 'inherit', polish: 'inherit', review: { provider: 'opencode-go', model: 'fast' }, continuity: 'inherit',
  })
  expect(() => normalizeWritingModel('opencode-go')).toThrow(/opencode-go is not provided by this plugin/)
  expect(() => normalizeWritingModel({ body: 'opencode-go' })).toThrow(/opencode-go is not provided by this plugin/)
  expect(() => normalizeWritingModel('pi-ai')).toThrow(/must be inherit/)
  expect(() => normalizeWritingModel({ body: 'pi-ai' })).toThrow(/writingModel.body must be inherit or \{ provider, model \}/)
  expect(normalizeWritingModel('inherit')).toEqual({
    settings: 'inherit', planning: 'inherit', body: 'inherit', polish: 'inherit', review: 'inherit', continuity: 'inherit',
  })
  expect(normalizeWritingModel({ body: { provider: 'stage-fixture', model: 'strong-body' } })).toEqual({
    settings: 'inherit', planning: 'inherit', body: { provider: 'stage-fixture', model: 'strong-body' }, polish: 'inherit', review: 'inherit', continuity: 'inherit',
  })
  expect(normalizeWritingModel({ settings: { provider: 'stage-fixture', model: 'settings-model' }, continuity: 'inherit' })).toMatchObject({
    settings: { provider: 'stage-fixture', model: 'settings-model' }, continuity: 'inherit',
  })
  expect(() => normalizeWritingModel({ body: { provider: ' ', model: 'strong' } })).toThrow(/nonblank provider and model/)
  expect(() => normalizeWritingModel({ body: { provider: 'stage-fixture', model: '   ' } })).toThrow(/nonblank provider and model/)
  expect(() => normalizeWritingModel({ body: { provider: 'stage-fixture', model: 'strong', extra: true } })).toThrow(/only accepts provider and model/)
})

it('treats historical three-key and five-key maps as the same route as an explicit six-key deployment', () => {
  const historical = { planning: 'inherit' as const, review: 'inherit' as const, body: { provider: 'stage-fixture', model: 'strong-body' } }
  const current = normalizeWritingModel({ ...historical, settings: 'inherit', polish: 'inherit', continuity: 'inherit' })
  expect(equalWritingModelMaps(historical, current)).toBe(true)
  expect(equalWritingModelMaps(historical, { ...current, settings: { provider: 'stage-fixture', model: 'other' } })).toBe(false)
  // A five-key map written before the sixth role existed matches an explicit polish: 'inherit'.
  const fiveKey = { settings: 'inherit' as const, planning: 'inherit' as const, body: 'inherit' as const, review: 'inherit' as const, continuity: 'inherit' as const }
  expect(equalWritingModelMaps(fiveKey, { ...fiveKey, polish: 'inherit' })).toBe(true)
  // A configured polish route is a real choice: it must not compare equal to the inherited role.
  expect(equalWritingModelMaps(fiveKey, { ...fiveKey, polish: { provider: 'stage-fixture', model: 'polish-model' } })).toBe(false)
  expect(equalWritingModelMaps(undefined, { settings: 'inherit', planning: 'inherit', body: 'inherit', polish: 'inherit', review: 'inherit', continuity: 'inherit' })).toBe(true)
  expect(stageWritingRole('settings')).toBe('settings')
  // Body polish is its own role, not the body or review route.
  expect(stageWritingRole('polish')).toBe('polish')
  expect(stageWritingRole('continuity')).toBe('continuity')
  // Research planning and external research are the same planning role.
  expect(stageWritingRole('research')).toBe('planning')
  expect(stageWritingRole('research-planning')).toBe('planning')
  expect(stageWritingRole('citation-repair')).toBe('review')
})

it('names the archive header after the first configured route, never after an inherited body', () => {
  expect(resolveArchiveModelLabel(normalizeWritingModel({ settings: { provider: 'host', model: 'settings-model' } }))).toBe('settings-model')
  expect(resolveArchiveModelLabel(normalizeWritingModel({ planning: { provider: 'host', model: 'planner' } }))).toBe('planner')
  // An inherited body must not short-circuit the search: the old code returned the session-follow label here.
  expect(resolveArchiveModelLabel(normalizeWritingModel({ body: 'inherit', planning: { provider: 'host', model: 'planner' } }))).toBe('planner')
  expect(resolveArchiveModelLabel(normalizeWritingModel({ body: 'inherit', settings: { provider: 'host', model: 'settings-model' } }))).toBe('settings-model')
  // A configured body still wins over the other roles: it is the stage the archive is mostly made of.
  expect(resolveArchiveModelLabel(normalizeWritingModel({ body: { provider: 'host', model: 'body-model' }, planning: { provider: 'host', model: 'planner' } }))).toBe('body-model')
  // Every role inherits: the running Agent's model is what the stages actually used.
  expect(resolveArchiveModelLabel(normalizeWritingModel('inherit'), { model: 'agent-model' })).toBe('agent-model')
  expect(resolveArchiveModelLabel(normalizeWritingModel('inherit'))).toBe('跟随会话模型')
  expect(resolveArchiveModelLabel(normalizeWritingModel('inherit'), { model: '   ' })).toBe('跟随会话模型')
  expect(resolveArchiveModelLabel(undefined)).toBe('跟随会话模型')
})

/** The exact stage a child model request belongs to, read from the same TASK_DATA envelope the prompt carries. */
function stageOf(request: { readonly messages: readonly { readonly content: readonly { readonly type: string; readonly text?: string }[] }[] }): { readonly kind: string; readonly batch?: string } | undefined {
  const marker = '\n\nTASK_DATA\n\n'
  const texts = request.messages.flatMap(message => message.content.flatMap(block => block.type === 'text' && block.text !== undefined ? [block.text] : []))
  // A version-19 body request is the plain Chinese brief, with no TASK_DATA envelope to read its kind from.
  if (texts.some(text => text.includes('# 写作要求') && text.includes('=== SCENE'))) return { kind: 'body' }
  const text = texts.find(item => item.includes(marker))
  if (text === undefined) return undefined
  const body = text.slice(text.indexOf(marker) + marker.length)
  const hosted = body.indexOf('\n\nHOST_INPUTS\n\n')
  const parsed = JSON.parse(hosted < 0 ? body : body.slice(0, hosted)) as { kind?: string; task?: unknown }
  if (parsed.kind === undefined) return undefined
  const task = typeof parsed.task === 'string' ? JSON.parse(parsed.task) as { batch?: unknown } : undefined
  return { kind: parsed.kind, ...(typeof task?.batch === 'string' ? { batch: task.batch } : {}) }
}

/** The six distinct routes a deployment can select, one per stage role. */
const perRoleModels = {
  settings: { provider: 'stage-fixture', model: 'settings-model' },
  planning: { provider: 'stage-fixture', model: 'planning-model' },
  body: { provider: 'stage-fixture', model: 'body-model' },
  polish: { provider: 'stage-fixture', model: 'polish-model' },
  review: { provider: 'stage-fixture', model: 'review-model' },
  continuity: { provider: 'stage-fixture', model: 'continuity-model' },
} as const

it('sends every sub-stage to its own configured model, including the settings consistency review and external research', { timeout: 120_000 }, async () => {
  // One external question keeps the real research-execution child, so its configured route is observable.
  const fixture = await useWritingFixture({ executionLimits: { writingModel: normalizeWritingModel(perRoleModels) }, researchPlanning: 'external-required' })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  const requests = fixture.childRequests.map(request => ({ request, stage: stageOf(request) }))
  const modelOf = (predicate: (stage: { readonly kind: string; readonly batch?: string }) => boolean, label: string): string[] => {
    const matched = requests.filter(item => item.stage !== undefined && predicate(item.stage)).map(item => item.request.model)
    expect(matched.length, `the run must execute ${label}`).toBeGreaterThan(0)
    return matched
  }
  // A settings draft and its repairs generate settings; the consistency review of that batch is a review stage.
  for (const model of modelOf(stage => stage.kind === 'settings' && stage.batch !== 'consistency', 'a settings draft')) expect(model).toBe(perRoleModels.settings.model)
  for (const model of modelOf(stage => stage.kind === 'settings' && stage.batch === 'consistency', 'the settings consistency review')) expect(model).toBe(perRoleModels.review.model)
  for (const model of modelOf(stage => stage.kind === 'book-outline' || stage.kind === 'chapter-outline', 'an outline stage')) expect(model).toBe(perRoleModels.planning.model)
  for (const model of modelOf(stage => stage.kind === 'research-planning', 'research planning')) expect(model).toBe(perRoleModels.planning.model)
  // External research children run on the planning role, not on the parent model.
  for (const model of modelOf(stage => stage.kind === 'research', 'external research')) expect(model).toBe(perRoleModels.planning.model)
  for (const model of modelOf(stage => stage.kind === 'body', 'a body stage')) expect(model).toBe(perRoleModels.body.model)
  // This fixture keeps the sixth stage off, so a configured polish route is never used by a run that did not opt in.
  expect(requests.some(item => item.stage?.kind === 'polish')).toBe(false)
  for (const model of modelOf(stage => stage.kind === 'review', 'a review stage')) expect(model).toBe(perRoleModels.review.model)
  for (const model of modelOf(stage => stage.kind === 'continuity', 'a continuity stage')) expect(model).toBe(perRoleModels.continuity.model)
  // Every request, including a repair, names a configured route: no stage falls back to the parent model.
  const configured: string[] = Object.values(perRoleModels).map(route => route.model)
  expect(requests.filter(item => item.stage !== undefined).every(item => configured.includes(item.request.model))).toBe(true)
  expect(requests.some(item => item.request.model === 'inherited-model')).toBe(false)
})

it('resumes a run after the deployment changes writingModel without a limits refusal and uses the new route', { timeout: 120_000 }, async () => {
  const stored = normalizeWritingModel({ body: { provider: 'stage-fixture', model: 'before-body' } })
  const fixture = await useWritingFixture({ executionLimits: { writingModel: stored } })
  const begun = await fixture.runs.begin(fixture.actor, {
    ...fixture.input, chapterCount: 1, throughChapter: 1, revision: null, executionLimits: { ...fixture.runner.limits },
    serviceLimits: { ...fixture.service.limits, ...fixture.service.researchLimits },
  })
  expect(begun.executionLimits.writingModel).toEqual(stored)
  const stopped = await fixture.runs.finish(fixture.actor, begun.id, 'stopped', 'Stopped before native work.')
  // The author changes the body model in Settings after the run was stopped.
  const updated = normalizeWritingModel({ body: { provider: 'stage-fixture', model: 'after-body' } })
  fixture.runner.limits.writingModel = updated
  const outcome = await fixture.run(exec => fixture.runner.resume(exec, stopped.id, false))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  // The run keeps its stored history, while every stage it executes now uses the live route.
  expect(outcome.value.executionLimits.writingModel).toEqual(stored)
  const bodies = fixture.childRequests.filter(request => stageOf(request)?.kind === 'body')
  expect(bodies.length).toBeGreaterThan(0)
  expect(bodies.every(request => request.model === 'after-body')).toBe(true)
})

it('falls back to the run store executionLimits writingModel when the deployment names no route', { timeout: 120_000 }, async () => {
  // A caller that constructs the runner without a writingModel keeps the run's own map as the route.
  const fixture = await useWritingFixture()
  expect(fixture.runner.limits.writingModel).toBeUndefined()
  const stored = normalizeWritingModel({ body: { provider: 'stage-fixture', model: 'stored-body' } })
  const begun = await fixture.runs.begin(fixture.actor, {
    ...fixture.input, chapterCount: 1, throughChapter: 1, revision: null, executionLimits: { ...fixture.runner.limits, writingModel: stored },
    serviceLimits: { ...fixture.service.limits, ...fixture.service.researchLimits },
  })
  const stopped = await fixture.runs.finish(fixture.actor, begun.id, 'stopped', 'Stopped before native work.')
  const outcome = await fixture.run(exec => fixture.runner.resume(exec, stopped.id, false))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  const bodies = fixture.childRequests.filter(request => stageOf(request)?.kind === 'body')
  expect(bodies.length).toBeGreaterThan(0)
  expect(bodies.every(request => request.model === 'stored-body')).toBe(true)
})

it('labels the published archive with a configured role even when the body inherits the session model', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { writingModel: normalizeWritingModel({ body: 'inherit', planning: { provider: 'stage-fixture', model: 'archive-planner' } }) } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  const html = await readFile(join(fixture.root, '.dsh-story', fixture.novel.id, archiveFilename(fixture.novel.title)), 'utf8')
  expect(html).toContain('archive-planner')
  expect(html).not.toContain('跟随会话模型')
  expect(html).not.toContain('inherited-model')
  expect(fixture.ctx.llm.listProviders().map(provider => provider.id)).not.toContain('opencode-go')
})
