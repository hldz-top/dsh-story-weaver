import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import Storage from '@deepseek-ai/dsh-storage'
import * as JsonStorage from '@deepseek-ai/dsh-storage-json'
import * as DomainStorage from '@deepseek-ai/dsh-storage-domain'
import { LlmAdapter, type GenerateOptions, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { expect, it, onTestFinished } from 'vitest'
import * as Story from '../src/index.ts'
import { normalizeWritingModel } from '../src/writing-model.ts'
import { mountPluginRuntime } from './support/plugin-runtime.ts'

/** Host-owned OpenCode Go route. The plugin must leave this registration untouched. */
class HostOpenCodeGo extends LlmAdapter {
  override providerInfo(provider: string) { return { id: provider, name: 'Host OpenCode Go' } }
  override stream(_options: GenerateOptions): AsyncIterable<StreamChunk> {
    throw new Error('Plugin startup must not call the host OpenCode Go adapter')
  }
}

const volatileWrite = Symbol.for('cosmokit.volatile.write')
type VolatileReference = { readonly get: () => unknown } & { readonly [volatileWrite]: (value: unknown) => void }

const unsafeDirectories = [
  '', ' ', '/preview', 'C:/preview', 'C:preview', '\\\\server\\share', '//server/share',
  '.', '..', 'preview/../versions', 'preview/./versions', 'preview//versions', 'preview/',
  'preview\\versions', 'preview\0versions', ' preview', 'preview ',
]

it.each(unsafeDirectories)('rejects unsafe previewDirectory %j before accessing host services', async (previewDirectory) => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  const config = new Story.Config({ ...new Story.Config(), previewDirectory })
  await expect(Story.apply(ctx, config)).rejects.toThrow('previewDirectory must be a normalized relative directory')
  expect(ctx.get('story')).toBeUndefined()
})

it('keeps the default preview directory relative to the Session workspace', () => {
  expect(new Story.Config().previewDirectory).toBe('.dsh-story')
  expect(new Story.Config().allowIncompleteSettings).toBe(false)
  expect(new Story.Config().allowSettingsImport).toBe(false)
  expect(new Story.Config().reuseSettingsSnapshot).toBe(true)
  expect(new Story.Config().plantLedger).toBe(true)
  expect(new Story.Config().hookRotation).toBe(true)
  expect(new Story.Config().openingIn50).toBe(true)
  expect(new Story.Config().characterSheet).toBe(true)
  expect(new Story.Config().maxCharacters).toBe(12)
  expect(new Story.Config().sceneCast).toBe(true)
  expect(new Story.Config().strictCast).toBe(false)
  expect(new Story.Config().castInjection).toBe(true)
  expect(new Story.Config().maxCastCardChars).toBe(1200)
  expect(new Story.Config().characterReview).toBe(true)
  expect(new Story.Config().bodyPatchFallback).toBe(false)
  // A new run pauses at settings, the book outline and each chapter-outline batch unless a call says otherwise.
  expect(new Story.Config().outlineReviewPause).toBe('all')
  expect(new Story.Config().pacingPreset).toBe('concept-serial')
  // The sixth writing stage is on for new runs; stored runs without the field stay off.
  expect(new Story.Config().polishEnabled).toBe(true)
})

it('accepts one stage reasoning effort for every stage or a map that overrides one class', () => {
  const withEffort = (stageReasoningEffort: unknown) => new Story.Config({ ...new Story.Config(), stageReasoningEffort } as never)
  expect(withEffort('low').stageReasoningEffort).toBe('low')
  expect(withEffort('inherit').stageReasoningEffort).toBe('inherit')
  expect(withEffort('minimal').stageReasoningEffort).toBe('minimal')
  expect(withEffort({ review: 'high' }).stageReasoningEffort).toEqual({ review: 'high' })
  expect(withEffort({ review: 'inherit' }).stageReasoningEffort).toEqual({ review: 'inherit' })
  expect(withEffort({ planning: 'high', body: 'max', settings: 'xhigh', continuity: 'medium' }).stageReasoningEffort).toEqual({
    planning: 'high', body: 'max', settings: 'xhigh', continuity: 'medium',
  })
  // The optional sixth stage names its own effort; no other role's effort is implied.
  expect(withEffort({ polish: 'medium' }).stageReasoningEffort).toEqual({ polish: 'medium' })
  expect(() => withEffort('   ')).toThrow()
  expect(() => withEffort({ review: ' ' })).toThrow()
})

it.each(['.dsh-story', 'novels/versions', '小说/预览'])('loads the plugin with relative previewDirectory %j', async (previewDirectory) => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-story-config-'))
  const ctx = new Context()
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(join(root, 'workspace'))
  await mountAgentLoopTestDependencies(ctx)
  await mountPluginRuntime(ctx, root)
  await ctx.plugin(Storage)
  await ctx.plugin(JsonStorage, { root: join(root, 'storage') })
  await ctx.plugin(DomainStorage, { backend: 'json' })
  await ctx.plugin(LocalFileSystem, { cwd: root })
  const config = new Story.Config({ ...new Story.Config(), previewDirectory, maxRepairAttempts: 0 })
  await ctx.plugin(Story, config)
  expect(ctx.get('story')).toBeDefined()
  for (const tool of ['story_preview', 'story_write', 'story_update', 'story_revise', 'story_resume', 'story_stop',
    'story_get_settings', 'story_get_manuscript', 'story_settings_catalog', 'story_read_run_output', 'story_get_run', 'story_list_runs']) {
    expect(ctx.tools.get(tool), `Loaded plugin must register ${tool}`).toBeDefined()
  }
  expect(ctx.subagents.getProvider('spawn')).toBeDefined()
  expect(ctx.llm.listProviders().map(provider => provider.id)).not.toContain('opencode-go')
})

it('keeps a host OpenCode Go registration and adds no plugin adapter', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-story-config-'))
  const ctx = new Context()
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(join(root, 'workspace'))
  await mountAgentLoopTestDependencies(ctx)
  await mountPluginRuntime(ctx, root)
  await ctx.plugin(Storage)
  await ctx.plugin(JsonStorage, { root: join(root, 'storage') })
  await ctx.plugin(DomainStorage, { backend: 'json' })
  await ctx.plugin(LocalFileSystem, { cwd: root })
  ctx.effect(() => ctx.llm.registerAdapter(['opencode-go'], new HostOpenCodeGo()))
  await ctx.plugin(Story, new Story.Config())
  expect(ctx.llm.listProviders().filter(provider => provider.id === 'opencode-go')).toEqual([{ id: 'opencode-go', name: 'Host OpenCode Go' }])
})

it('admits a host object route that names opencode-go, while the plugin still registers no adapter', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-story-config-'))
  const ctx = new Context()
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(join(root, 'workspace'))
  await mountAgentLoopTestDependencies(ctx)
  await mountPluginRuntime(ctx, root)
  await ctx.plugin(Storage)
  await ctx.plugin(JsonStorage, { root: join(root, 'storage') })
  await ctx.plugin(DomainStorage, { backend: 'json' })
  await ctx.plugin(LocalFileSystem, { cwd: root })
  // A provider and model chosen from the host catalog is the host's decision, not this plugin's. The route is admitted;
  // executeStage checks that the provider is registered on the host.
  const writingModel = { settings: 'inherit' as const, planning: 'inherit' as const, body: { provider: 'opencode-go', model: 'strong' }, polish: 'inherit' as const, review: 'inherit' as const, continuity: 'inherit' as const }
  await ctx.plugin(Story, new Story.Config({ ...new Story.Config(), writingModel }))
  expect(ctx.get('story')).toBeDefined()
  expect(ctx.get('storyRunner')?.limits.writingModel).toEqual(writingModel)
  // The plugin itself still registers no adapter for that provider.
  expect(ctx.llm.listProviders().map(provider => provider.id)).not.toContain('opencode-go')
})

it('applies a live Cordis volatile writingModel update to the running runner limits', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-story-config-'))
  const ctx = new Context()
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  const warnings: unknown[][] = []
  ctx.effect(() => ctx.logger.exporter({ export: message => { if (message.type === 'warn') warnings.push([...message.args]) } }))
  await mkdir(join(root, 'workspace'))
  await mountAgentLoopTestDependencies(ctx)
  await mountPluginRuntime(ctx, root)
  await ctx.plugin(Storage)
  await ctx.plugin(JsonStorage, { root: join(root, 'storage') })
  await ctx.plugin(DomainStorage, { backend: 'json' })
  await ctx.plugin(LocalFileSystem, { cwd: root })
  const fiber = await ctx.plugin(Story, new Story.Config())
  const runner = ctx.get('storyRunner')
  if (runner === undefined) throw new Error('Story plugin did not provide a runner')
  expect(runner.limits.writingModel).toEqual(normalizeWritingModel('inherit'))
  const live = (fiber as unknown as { effectiveConfig: Story.Config }).effectiveConfig
  const reference = live.writingModel as unknown as VolatileReference
  expect(typeof reference[volatileWrite]).toBe('function')
  // A Settings save commits a validated volatile snapshot; the running runner must read it on the next stage.
  reference[volatileWrite]({
    settings: { provider: 'host-catalog', model: 'settings-live' },
    planning: 'inherit', body: 'inherit', polish: 'inherit', review: 'inherit', continuity: 'inherit',
  })
  expect(runner.limits.writingModel).toEqual({
    settings: { provider: 'host-catalog', model: 'settings-live' },
    planning: 'inherit', body: 'inherit', polish: 'inherit', review: 'inherit', continuity: 'inherit',
  })
  reference[volatileWrite]({ planning: { provider: 'host-catalog', model: 'planner-live' }, body: 'inherit' })
  expect(runner.limits.writingModel).toEqual(normalizeWritingModel({ planning: { provider: 'host-catalog', model: 'planner-live' }, body: 'inherit' }))
  // A refused live value is logged and keeps the previous route: it is never silently swallowed back to inherit.
  reference[volatileWrite]('opencode-go')
  expect(runner.limits.writingModel).toEqual(normalizeWritingModel({ planning: { provider: 'host-catalog', model: 'planner-live' }, body: 'inherit' }))
  expect(warnings.some(args => String(args[0]).includes('live %s was refused') && args[1] === 'writingModel')).toBe(true)
  // One valid field still applies after that refusal.
  reference[volatileWrite]({ body: { provider: 'host-catalog', model: 'body-live' } })
  expect(runner.limits.writingModel).toEqual(normalizeWritingModel({ body: { provider: 'host-catalog', model: 'body-live' } }))
  // Switching every role back to inherit takes effect the same way.
  reference[volatileWrite]('inherit')
  expect(runner.limits.writingModel).toEqual(normalizeWritingModel('inherit'))
})

it('publishes the bounded native run defaults without overriding the model route', () => {
  const config = new Story.Config()
  expect(config).toMatchObject({ stageProvider: 'spawn', maxDelegationDepth: 2, maxStageRequests: 96,
    stageTimeoutMs: 600_000, maxRepairAttempts: 2, maxParallelStages: 3, settingsCandidateCount: 1, maxRunAttempts: 512,
    minChapterWords: 3000, maxChapterWords: 5000 })
  expect(Object.hasOwn(config, 'provider')).toBe(false)
  expect(Object.hasOwn(config, 'model')).toBe(false)
  expect(config.writingModel).toBe('inherit')
  expect(config.researchEnabled).toBe(false)
  expect(config.researchBudgetFloor).toBe(1)
})

const positiveRunFields = ['maxDelegationDepth', 'maxStageRequests', 'stageTimeoutMs', 'maxParallelStages', 'settingsCandidateCount', 'maxRunAttempts'] as const
it.each(positiveRunFields.flatMap(field => [0, -1, 1.5, Number.POSITIVE_INFINITY, Number.NaN, Number.MAX_SAFE_INTEGER + 1].map(value => ({ field, value }))))(
  'rejects $field=$value before opening storage', async ({ field, value }) => {
    const ctx = new Context()
    onTestFinished(async () => { await ctx.fiber.dispose() })
    await expect(Story.apply(ctx, { ...new Story.Config(), [field]: value })).rejects.toThrow(`${field} must be a finite positive integer`)
    expect(ctx.get('story')).toBeUndefined()
    expect(ctx.get('storyRunner')).toBeUndefined()
  },
)

it.each([-1, 1.5, Number.POSITIVE_INFINITY, Number.NaN, Number.MAX_SAFE_INTEGER + 1])('rejects invalid repair limit %s before opening storage', async value => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  await expect(Story.apply(ctx, { ...new Story.Config(), maxRepairAttempts: value })).rejects.toThrow('maxRepairAttempts must be a finite nonnegative integer')
})

it.each([
  { override: { stageTimeoutMs: 2_147_483_648 }, message: 'stageTimeoutMs exceeds the supported timer range' },
  { override: { stageProvider: '  ' }, message: 'stageProvider must name a configured native in-process spawn provider' },
  { override: { writingModel: 'opencode-go' }, message: 'writingModel opencode-go is not provided by this plugin. OpenCode Go is a host subscription. Set writingModel to inherit so writing stages use the parent model and subscription.' },
  { override: { writingModel: 'pi-ai' }, message: 'writingModel must be inherit so writing stages use the configured parent model and subscription' },
  { override: { writingModel: { body: 'opencode-go' } }, message: 'writingModel opencode-go is not provided by this plugin. OpenCode Go is a host subscription. Set writingModel to inherit so writing stages use the parent model and subscription.' },
  { override: { researchBudgetFloor: -1 }, message: 'researchBudgetFloor must be a finite nonnegative integer' },
  { override: { outlineReviewPause: 'never' }, message: 'outlineReviewPause must be all, settings, book-outline, chapter-outline, or none' },
  { override: { pacingPreset: 'never' }, message: 'pacingPreset must be fast-payoff, concept-serial, suspense-drama, or custom' },
])('rejects an unsupported native runtime setting: $message', async ({ override, message }) => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  // The rejected writingModel strings are intentionally not assignable to Config; the apply() guard is the subject here.
  await expect(Story.apply(ctx, { ...new Story.Config(), ...override } as never)).rejects.toThrow(message)
  expect(ctx.get('story')).toBeUndefined()
  expect(ctx.get('storyRunner')).toBeUndefined()
})
