/** Settings draft math and the client settings-page registration. */
import { isValidElement } from 'react'
import { Context } from '@deepseek-ai/cordis'
import { expect, onTestFinished, test } from 'vitest'
import { PacingPresets, type StorySettingsProps } from '../src/client/StorySettings.tsx'
import { apply, inject } from '../src/client/index.ts'
import { en, zh } from '../src/client/locales.ts'
import { OUTLINE_REVIEW_PAUSE_VALUES } from '../src/outline-pause.ts'
import { PACING_PRESET_VALUES, PACING_PRESET_WORD_RANGES } from '../src/pacing-preset.ts'
import {
  SETTINGS_STAGE_ROLES, applyPacingPreset, availableEffortsForRole, buildResetSettingsOps, buildSettingsMutationOps, draftFromConfig, isDraftDirty,
  modelSelectionKey, parseModelSelectionKey, validateStorySettingsDraft,
} from '../src/client/settings-model.ts'

const catalog = {
  groups: [
    {
      id: 'deepseek',
      name: 'DeepSeek',
      models: [
        { id: 'reasoner', name: 'Reasoner', reasoning: { efforts: [{ id: 'high', name: 'High' }, { id: 'max', name: 'Max' }], defaultEffort: 'high' } },
        { id: 'kimi-k3', name: 'Kimi' },
      ],
    },
  ],
}

test('draftFromConfig accepts inherit, a historical three-key map and a single effort string', () => {
  expect(draftFromConfig(undefined).models).toEqual({ settings: 'inherit', planning: 'inherit', body: 'inherit', polish: 'inherit', review: 'inherit', continuity: 'inherit' })
  expect(draftFromConfig({ writingModel: 'inherit' }).models.continuity).toBe('inherit')
  const historical = draftFromConfig({
    writingModel: { planning: 'inherit', review: { provider: 'deepseek', model: 'reasoner' }, body: 'inherit' },
    stageReasoningEffort: 'max',
    stageTimeoutMs: 120_000,
  })
  expect(historical.models).toEqual({
    settings: 'inherit', planning: 'inherit', body: 'inherit', polish: 'inherit', review: { provider: 'deepseek', model: 'reasoner' }, continuity: 'inherit',
  })
  expect(historical.efforts).toEqual({ settings: 'max', planning: 'max', body: 'max', polish: 'max', review: 'max', continuity: 'max' })
  expect(historical.stageTimeoutMinutes).toBe(2)
  expect(draftFromConfig({ stageReasoningEffort: { review: 'inherit', body: 'high' } }).efforts).toMatchObject({ review: 'inherit', body: 'high', planning: 'default' })
  expect(draftFromConfig({ minChapterWords: 3200, researchEnabled: true, previewDirectory: 'novels/preview' })).toMatchObject({
    minChapterWords: 3200, researchEnabled: true, previewDirectory: 'novels/preview', aiToneBlocking: true,
  })
})

test('the sixth stage is routed and the polish switch round-trips through the draft and one atomic save', () => {
  expect(SETTINGS_STAGE_ROLES).toEqual(['settings', 'planning', 'body', 'polish', 'review', 'continuity'])
  const base = draftFromConfig({})
  // A deployment that never stored the switch gets the plugin default: polish on.
  expect(base.polishEnabled).toBe(true)
  expect(draftFromConfig({ polishEnabled: false }).polishEnabled).toBe(false)
  const off = { ...base, polishEnabled: false }
  expect(isDraftDirty(off, base)).toBe(true)
  expect(buildSettingsMutationOps(off, base)).toEqual([{ op: 'set', path: ['polishEnabled'], value: false }])
  expect(buildSettingsMutationOps(draftFromConfig({ polishEnabled: false }), draftFromConfig({ polishEnabled: false }))).toEqual([])
  // The polish role is a normal route in the same map, and its effort is independent of the body's.
  const routed = { ...base, models: { ...base.models, polish: { provider: 'deepseek', model: 'reasoner' } as const }, efforts: { ...base.efforts, polish: 'high' } }
  expect(buildSettingsMutationOps(routed, base).slice(0, 2)).toEqual([
    { op: 'set', path: ['writingModel'], value: {
      settings: 'inherit', planning: 'inherit', body: 'inherit', polish: { provider: 'deepseek', model: 'reasoner' }, review: 'inherit', continuity: 'inherit',
    } },
    { op: 'set', path: ['stageReasoningEffort'], value: { polish: 'high' } },
  ])
  // Restoring defaults clears the new switch with every other field this panel owns.
  expect(buildResetSettingsOps().map(op => op.path[0])).toContain('polishEnabled')
})

test('model keys survive slashes and colons in the provider or model id', () => {
  const route = { provider: 'open/code', model: 'strong:v2' }
  expect(parseModelSelectionKey(modelSelectionKey(route))).toEqual(route)
  expect(parseModelSelectionKey('inherit')).toBe('inherit')
  expect(() => parseModelSelectionKey('provider/model')).toThrow(/invalid model selection/)
})

test('availableEffortsForRole disables the control when a role follows the session', () => {
  for (const role of SETTINGS_STAGE_ROLES) {
    expect(availableEffortsForRole(role, 'inherit', catalog)).toEqual({ supported: false, reason: 'inherit', options: ['default'] })
    expect(availableEffortsForRole(role, 'inherit', undefined)).toEqual({ supported: false, reason: 'inherit', options: ['default'] })
  }
})

test('availableEffortsForRole reports unavailable while the selected model is absent from the catalog', () => {
  expect(availableEffortsForRole('body', { provider: 'deepseek', model: 'missing' }, catalog))
    .toEqual({ supported: false, reason: 'unavailable', options: ['default'] })
  expect(availableEffortsForRole('body', { provider: 'deepseek', model: 'reasoner' }, undefined))
    .toEqual({ supported: false, reason: 'unavailable', options: ['default'] })
})

test('availableEffortsForRole reports unsupported for a model without reasoning efforts', () => {
  expect(availableEffortsForRole('body', { provider: 'deepseek', model: 'kimi-k3' }, catalog))
    .toEqual({ supported: false, reason: 'unsupported', options: ['default'] })
  const empty = { groups: [{ id: 'lab', models: [{ id: 'bare', reasoning: { efforts: [] } }] }] }
  expect(availableEffortsForRole('review', { provider: 'lab', model: 'bare' }, empty))
    .toEqual({ supported: false, reason: 'unsupported', options: ['default'] })
  const missingReasoning = { groups: [{ id: 'lab', models: [{ id: 'plain' }] }] }
  expect(availableEffortsForRole('review', { provider: 'lab', model: 'plain' }, missingReasoning))
    .toEqual({ supported: false, reason: 'unsupported', options: ['default'] })
})

test('availableEffortsForRole reads effort ids, labels and default names from the selected model', () => {
  expect(availableEffortsForRole('body', { provider: 'deepseek', model: 'reasoner' }, catalog)).toEqual({
    supported: true, options: ['default', 'high', 'max'], labels: { high: 'High', max: 'Max' }, defaultLabel: 'High',
  })
  const custom = {
    groups: [{
      id: 'lab', name: 'Lab',
      models: [{ id: 'tuned', reasoning: { efforts: [{ id: 'minimal', name: 'Minimal' }, { id: 'xhigh', name: 'Extra High' }], defaultEffort: 'xhigh' } }],
    }],
  }
  expect(availableEffortsForRole('planning', { provider: 'lab', model: 'tuned' }, custom)).toEqual({
    supported: true, options: ['default', 'minimal', 'xhigh'], labels: { minimal: 'Minimal', xhigh: 'Extra High' }, defaultLabel: 'Extra High',
  })
  const unnamedDefault = { groups: [{ id: 'lab', models: [{ id: 'tuned', reasoning: { efforts: [{ id: 'minimal', name: 'Minimal' }], defaultEffort: 'custom' } }] }] }
  expect(availableEffortsForRole('planning', { provider: 'lab', model: 'tuned' }, unnamedDefault)).toMatchObject({
    supported: true, options: ['default', 'minimal'], labels: { minimal: 'Minimal' }, defaultLabel: 'custom',
  })
  const stringEfforts = { groups: [{ id: 'lab', models: [{ id: 'tuned', reasoning: { efforts: ['low', ''] } }] }] }
  expect(availableEffortsForRole('planning', { provider: 'lab', model: 'tuned' }, stringEfforts)).toEqual({
    supported: true, options: ['default', 'low'], labels: {},
  })
})

test('validateStorySettingsDraft rejects bounds, timeout, repair, parallelism and unsafe directories', () => {
  const draft = draftFromConfig({})
  expect(validateStorySettingsDraft(draft)).toBeNull()
  expect(validateStorySettingsDraft({ ...draft, minChapterWords: 6000 })).toBe('settings.error.words')
  expect(validateStorySettingsDraft({ ...draft, maxChapterWords: 0 })).toBe('settings.error.words')
  expect(validateStorySettingsDraft({ ...draft, stageTimeoutMinutes: 0 })).toBe('settings.error.timeout')
  expect(validateStorySettingsDraft({ ...draft, stageTimeoutMinutes: 61 })).toBe('settings.error.timeout')
  expect(validateStorySettingsDraft({ ...draft, maxRepairAttempts: 11 })).toBe('settings.error.repair')
  expect(validateStorySettingsDraft({ ...draft, maxRepairAttempts: -1 })).toBe('settings.error.repair')
  expect(validateStorySettingsDraft({ ...draft, maxParallelStages: 0 })).toBe('settings.error.parallel')
  expect(validateStorySettingsDraft({ ...draft, previewDirectory: '../secret' })).toBe('settings.error.directory')
  expect(validateStorySettingsDraft({ ...draft, previewDirectory: 'novels/preview' })).toBeNull()
})

test('mutation ops never write an explicit effort for a follow-session role', () => {
  const base = draftFromConfig({ writingModel: 'inherit', minChapterWords: 3000, stageTimeoutMs: 600_000 })
  expect(buildSettingsMutationOps(base, base)).toEqual([])
  expect(isDraftDirty(base, base)).toBe(false)
  // An effort on a follow-session role is ineffective, so it neither lights up Save nor reaches the host.
  const inheritedEffort = { ...base, efforts: { ...base.efforts, body: 'high' } }
  expect(isDraftDirty(inheritedEffort, base)).toBe(false)
  expect(buildSettingsMutationOps(inheritedEffort, base)).toEqual([])

  const edited = {
    ...base,
    models: { ...base.models, body: { provider: 'deepseek', model: 'reasoner' }, review: { provider: 'deepseek', model: 'reasoner' } },
    efforts: { ...base.efforts, body: 'high', review: 'high' },
    minChapterWords: 3200,
    stageTimeoutMinutes: 12,
    researchEnabled: true,
  }
  expect(isDraftDirty(edited, base)).toBe(true)
  expect(buildSettingsMutationOps(edited, base)).toEqual([
    { op: 'set', path: ['writingModel'], value: {
      settings: 'inherit', planning: 'inherit', body: { provider: 'deepseek', model: 'reasoner' }, polish: 'inherit', review: { provider: 'deepseek', model: 'reasoner' }, continuity: 'inherit',
    } },
    { op: 'set', path: ['stageReasoningEffort'], value: { body: 'high', review: 'high' } },
    { op: 'set', path: ['minChapterWords'], value: 3200 },
    { op: 'set', path: ['stageTimeoutMs'], value: 720_000 },
    { op: 'set', path: ['researchEnabled'], value: true },
  ])

  // A selected body role keeps its effort while the inherited review role's stale effort is dropped.
  const mixed = { ...base, models: { ...base.models, body: { provider: 'deepseek', model: 'reasoner' } }, efforts: { ...base.efforts, body: 'medium', review: 'high' } }
  expect(buildSettingsMutationOps(mixed, base).slice(0, 2)).toEqual([
    { op: 'set', path: ['writingModel'], value: {
      settings: 'inherit', planning: 'inherit', body: { provider: 'deepseek', model: 'reasoner' }, polish: 'inherit', review: 'inherit', continuity: 'inherit',
    } },
    { op: 'set', path: ['stageReasoningEffort'], value: { body: 'medium' } },
  ])

  // Switching the last explicit model back to the session clears both the model map and the effort map.
  const explicitBase = {
    ...base,
    models: { ...base.models, review: { provider: 'deepseek', model: 'reasoner' } },
    efforts: { ...base.efforts, review: 'high' },
  }
  const backToSession = { ...explicitBase, models: { ...explicitBase.models, review: 'inherit' as const } }
  expect(buildSettingsMutationOps(backToSession, explicitBase)).toEqual([
    { op: 'unset', path: ['writingModel'] },
    { op: 'unset', path: ['stageReasoningEffort'] },
  ])

  // Reopening a historical document with an effort bound to a follow-session role is not dirty; the next save clears it.
  const legacy = draftFromConfig({ writingModel: 'inherit', stageReasoningEffort: 'medium' })
  const reopened = draftFromConfig({ writingModel: 'inherit', stageReasoningEffort: 'medium' })
  expect(isDraftDirty(reopened, legacy)).toBe(false)
  expect(isDraftDirty({ ...reopened, minChapterWords: 3200 }, legacy)).toBe(true)
  expect(buildSettingsMutationOps({ ...reopened, minChapterWords: 3200 }, legacy)).toEqual([
    { op: 'unset', path: ['stageReasoningEffort'] },
    { op: 'set', path: ['minChapterWords'], value: 3200 },
  ])

  const cleared = { ...edited, models: base.models, efforts: base.efforts }
  expect(buildSettingsMutationOps(cleared, edited).slice(0, 2)).toEqual([
    { op: 'unset', path: ['writingModel'] },
    { op: 'unset', path: ['stageReasoningEffort'] },
  ])
  expect(buildResetSettingsOps().map(op => op.path[0])).toEqual([
    'writingModel', 'stageReasoningEffort', 'minChapterWords', 'maxChapterWords', 'stageTimeoutMs',
    'maxRepairAttempts', 'maxParallelStages', 'outlineReviewPause', 'pacingPreset', 'polishEnabled', 'aiToneRepairFloor', 'aiToneBlocking', 'researchEnabled',
    'reuseSettingsSnapshot', 'plantLedger', 'hookRotation', 'openingIn50', 'characterSheet', 'sceneCast',
    'characterReview', 'bodyPatchFallback', 'previewDirectory',
  ])
  expect(buildResetSettingsOps().every(op => op.op === 'unset')).toBe(true)
})

test('apply mounts the settings page when configForms arrives later and reads a late remote', async () => {
  const registrations: Registration[] = []
  let forms: { get: (id: string) => { id: string }; whileServed?: undefined } | undefined
  let remote: { models: { catalog: () => Promise<{ ok: boolean; value?: unknown }> } } | undefined
  let pending: ((child: unknown) => void) | undefined
  const slots = {
    inject: (_name: string, callback: () => (() => void) | void) => {
      const dispose = callback()
      return () => dispose?.()
    },
    register: (entry: Registration['options'] & { name: string }) => {
      registrations.push({ name: entry.name, options: entry, label: () => entry.label?.() ?? '' })
      return () => {}
    },
  }
  const ctx = {
    effect: (callback: () => (() => void) | void) => callback(),
    on: () => () => {},
    get: (name: string) => name === 'configForms' ? forms : name === 'remote.models' ? remote?.models : name === 'remote' ? remote : undefined,
    locale: { register: () => () => {}, bind: () => (key: string) => key },
    slots,
    inject: (deps: readonly string[], callback: (child: unknown) => void) => {
      expect(deps).toEqual(['configForms'])
      pending = callback
    },
  }
  apply(ctx as never)
  expect(registrations.some(item => item.name === 'settings.section')).toBe(false)
  expect(pending).toBeTypeOf('function')
  forms = { get: () => ({ id: 'dsh-story-weaver' }) }
  pending?.(ctx)
  const loadCatalog = registrations.find(item => item.name === 'settings.section')?.options.inject?.().loadCatalog
  if (loadCatalog === undefined) throw new Error('delayed settings section did not inject loadCatalog')
  expect(registrations.filter(item => item.name === 'settings.section.icon')).toHaveLength(1)
  await expect(loadCatalog()).resolves.toBeUndefined()
  remote = { models: { catalog: async () => ({ ok: true, value: catalog }) } }
  await expect(loadCatalog()).resolves.toEqual(catalog)
})

test('zh and en settings dictionaries have the same keys', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort())
  expect(zh['settings.nav']).toBe('Story Weaver')
  expect(en['settings.nav']).toBe('Story Weaver')
  expect(zh['settings.title']).toBe('Dsh Story Weaver')
  expect(en['settings.title']).toBe('Dsh Story Weaver')
  for (const key of [
    'settings.limits.pacingPreset', 'settings.limits.pacingPreset.fast-payoff', 'settings.limits.pacingPreset.concept-serial',
    'settings.limits.pacingPreset.suspense-drama', 'settings.limits.pacingPreset.custom', 'settings.error.pacingPreset',
  ] as const) {
    expect(zh[key].length).toBeGreaterThan(0)
    expect(en[key].length).toBeGreaterThan(0)
    expect(zh[key]).not.toBe(en[key])
  }
})

test('pacing presets default to concept-serial, fill recommended bounds, and keep a hand-tuned custom range', () => {
  const base = draftFromConfig({})
  expect(base.pacingPreset).toBe('concept-serial')
  expect(base.outlineReviewPause).toBe('all')
  expect(base.minChapterWords).toBe(3000)
  expect(base.maxChapterWords).toBe(5000)
  expect(draftFromConfig({ pacingPreset: 'fast-payoff' }).pacingPreset).toBe('fast-payoff')
  expect(draftFromConfig({ pacingPreset: 'never' }).pacingPreset).toBe('concept-serial')
  expect(draftFromConfig({ outlineReviewPause: 'never' }).outlineReviewPause).toBe('all')
  for (const pause of OUTLINE_REVIEW_PAUSE_VALUES) {
    expect(draftFromConfig({ outlineReviewPause: pause }).outlineReviewPause).toBe(pause)
    expect(validateStorySettingsDraft({ ...base, outlineReviewPause: pause })).toBeNull()
  }
  expect(OUTLINE_REVIEW_PAUSE_VALUES).toEqual(['all', 'settings', 'book-outline', 'chapter-outline', 'none'])

  for (const preset of PACING_PRESET_VALUES) {
    const next = applyPacingPreset({ ...base, minChapterWords: 1800, maxChapterWords: 1900 }, preset)
    const range = PACING_PRESET_WORD_RANGES[preset]
    expect(next.pacingPreset).toBe(preset)
    if (range === undefined) {
      expect(next.minChapterWords).toBe(1800)
      expect(next.maxChapterWords).toBe(1900)
    } else {
      expect(next).toMatchObject(range)
    }
  }
  const fast = applyPacingPreset(base, 'fast-payoff')
  expect(fast).toMatchObject({ pacingPreset: 'fast-payoff', minChapterWords: 2200, maxChapterWords: 3000 })
  // A hand edit of the bounds keeps the selected rhythm instead of flipping the card to custom.
  const tuned = { ...fast, minChapterWords: 2300 }
  expect(tuned.pacingPreset).toBe('fast-payoff')
  expect(validateStorySettingsDraft(tuned)).toBeNull()
  expect(buildSettingsMutationOps(tuned, base)).toEqual([
    { op: 'set', path: ['minChapterWords'], value: 2300 },
    { op: 'set', path: ['maxChapterWords'], value: 3000 },
    { op: 'set', path: ['pacingPreset'], value: 'fast-payoff' },
  ])
  const custom = applyPacingPreset(tuned, 'custom')
  expect(custom).toMatchObject({ pacingPreset: 'custom', minChapterWords: 2300, maxChapterWords: 3000 })
  expect(buildSettingsMutationOps(custom, tuned)).toEqual([{ op: 'set', path: ['pacingPreset'], value: 'custom' }])
  expect(buildSettingsMutationOps(applyPacingPreset(base, 'concept-serial'), base)).toEqual([
    { op: 'set', path: ['minChapterWords'], value: 2600 },
    { op: 'set', path: ['maxChapterWords'], value: 3800 },
  ])
  expect(validateStorySettingsDraft({ ...base, pacingPreset: 'compact' as never })).toBe('settings.error.pacingPreset')
  expect(validateStorySettingsDraft({ ...base, outlineReviewPause: 'never' as never })).toBe('settings.error.outlineReviewPause')
  expect(buildResetSettingsOps().map(op => op.path[0])).toContain('pacingPreset')

  expect(zh['settings.limits.pacingPreset.fast-payoff.hint']).toBe('开篇强冲突、单章欺-打-悬闭环、每3章爆点')
  expect(zh['settings.limits.pacingPreset.concept-serial.hint']).toBe('强设定反差、具象金手指代价、逻辑自洽')
  expect(zh['settings.limits.pacingPreset.suspense-drama.hint']).toBe('信息差递进、多线动机碰撞、每5章收束')
  expect(zh['settings.limits.pacingPreset.custom.hint']).toBe('不附加平台节奏约束，沿用手动字数区间')

  const applied: typeof base[] = []
  const selected = presetButtons(PacingPresets({
    draft: tuned,
    locked: false,
    onChange: next => { applied.push(next) },
    t: translator(zh),
  }))
  expect(selected.actionsStyle).toMatchObject({ display: 'grid' })
  expect(String(selected.actionsStyle && typeof selected.actionsStyle === 'object' ? selected.actionsStyle.gridTemplateColumns : '')).toContain('minmax')
  expect(selected.buttons.map(button => button.props['data-pacing-preset'])).toEqual(['fast-payoff', 'concept-serial', 'suspense-drama', 'custom'])
  expect(selected.buttons.map(button => button.props['aria-pressed'])).toEqual([true, false, false, false])
  expect(buttonText(selected.buttons[0]?.props.children)).toContain('快节奏爽文')
  expect(buttonText(selected.buttons[0]?.props.children)).toContain('七猫/番茄风 · 2200–3000 字')
  expect(buttonText(selected.buttons[0]?.props.children)).toContain('开篇强冲突、单章欺-打-悬闭环、每3章爆点')
  expect(buttonText(selected.buttons[1]?.props.children)).toContain('强设定反差、具象金手指代价、逻辑自洽')
  expect(buttonText(selected.buttons[2]?.props.children)).toContain('信息差递进、多线动机碰撞、每5章收束')
  expect(buttonText(selected.buttons[3]?.props.children)).toContain('不附加平台节奏约束，沿用手动字数区间')
  clickPreset(selected.buttons[3])
  expect(applied.at(-1)).toMatchObject({ pacingPreset: 'custom', minChapterWords: 2300, maxChapterWords: 3000 })
  clickPreset(selected.buttons[1])
  expect(applied.at(-1)).toMatchObject({ pacingPreset: 'concept-serial', minChapterWords: 2600, maxChapterWords: 3800 })
  clickPreset(selected.buttons[2])
  expect(applied.at(-1)).toMatchObject({ pacingPreset: 'suspense-drama', minChapterWords: 3000, maxChapterWords: 5000 })

  const locked = presetButtons(PacingPresets({
    draft: { ...base, minChapterWords: 2400, maxChapterWords: 3600 },
    locked: true,
    onChange: () => { throw new Error('locked preset click must stay on the disabled control') },
    t: translator(en),
  }))
  expect(locked.buttons.map(button => button.props['aria-pressed'])).toEqual([false, true, false, false])
  expect(locked.buttons.every(button => button.props.disabled === true)).toBe(true)
  expect(buttonText(locked.buttons[0]?.props.children)).toContain('Fast payoff')
  expect(buttonText(locked.buttons[3]?.props.children)).toContain('No platform rhythm constraint')
})

test('apply registers the settings section and refreshes its label when the locale changes', () => {
  const harness = settingsHarness({ forms: true, whileServed: true })
  apply(harness.ctx)
  const section = harness.registrations.filter(item => item.name === 'settings.section')
  const icon = harness.registrations.filter(item => item.name === 'settings.section.icon')
  expect(section).toHaveLength(1)
  expect(icon).toHaveLength(1)
  expect(section[0]?.options).toMatchObject({ id: 'dsh-story-weaver', order: 65, locale: 'dsh-story' })
  expect(icon[0]?.options).toMatchObject({ id: 'dsh-story-weaver' })
  expect(section[0]?.label()).toBe('Story Weaver')
  expect(harness.served).toEqual([['dsh-story-weaver']])
  const mountsBefore = harness.sectionMounts
  const bindsBefore = harness.bindCalls
  harness.locale = 'en'
  harness.emit('locale/change')
  // zh and en now share the same navigation label, so the remount itself proves locale/change was handled.
  expect(harness.sectionMounts).toBe(mountsBefore + 1)
  const refreshed = harness.registrations.filter(item => item.name === 'settings.section')
  expect(refreshed).toHaveLength(1)
  expect(refreshed[0]).not.toBe(section[0])
  expect(refreshed[0]?.label()).toBe('Story Weaver')
  expect(harness.bindCalls).toBeGreaterThan(bindsBefore)
  expect(harness.registrations.filter(item => item.name === 'settings.section.icon')).toHaveLength(1)
})

test('apply still registers when whileServed is absent and does nothing without configForms', () => {
  const direct = settingsHarness({ forms: true, whileServed: false })
  expect(() => apply(direct.ctx)).not.toThrow()
  expect(direct.registrations.map(item => item.name)).toContain('settings.section')
  expect(direct.registrations.map(item => item.name)).toContain('settings.section.icon')

  const bare = settingsHarness({ forms: false, whileServed: false })
  expect(() => apply(bare.ctx)).not.toThrow()
  expect(bare.registrations.some(item => item.name === 'settings.section' || item.name === 'settings.section.icon')).toBe(false)
  expect(bare.registrations.map(item => item.options.key)).toEqual(['story_preview', 'story_write', 'story_update', 'story_revise', 'story_resume'])
})

test('loadCatalog unwraps a remote result and leaves a failure undefined', async () => {
  const ok = settingsHarness({ forms: true, whileServed: true, catalog: { ok: true, value: catalog } })
  apply(ok.ctx)
  const loaded = ok.injected()?.loadCatalog
  if (loaded === undefined) throw new Error('settings section did not inject loadCatalog')
  await expect(loaded()).resolves.toEqual(catalog)
  const failed = settingsHarness({ forms: true, whileServed: true, catalog: { ok: false, error: { code: 'unavailable' } } })
  apply(failed.ctx)
  const failedLoad = failed.injected()?.loadCatalog
  if (failedLoad === undefined) throw new Error('settings section did not inject loadCatalog')
  await expect(failedLoad()).resolves.toBeUndefined()
})

test('a real Cordis context mounts the settings page and loads the catalog from remote.models', async () => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  const registrations: Registration[] = []
  const served: string[][] = []
  await provideService(ctx, 'slots', realSlots(registrations))
  await provideService(ctx, 'locale', realLocale())
  await provideService(ctx, 'uiSession', {})
  await provideService(ctx, 'configForms', realConfigForms(served))
  await provideService(ctx, 'remote.models', { catalog: async () => ({ ok: true, value: catalog }) })
  // The aggregate fallback must lose to the namespace service, so its failure cannot supply the value.
  await provideService(ctx, 'remote', { models: { catalog: async () => ({ ok: false, error: { code: 'unavailable' } }) } })

  // Strict injection is live in this context: an undeclared direct read throws inside a plugin fiber.
  await ctx.plugin({
    inject: [],
    apply(probe: Context) {
      expect(() => (probe as unknown as { configForms?: unknown }).configForms).toThrow(/cannot get property "configForms" without inject/)
      expect(() => (probe as unknown as { remote?: unknown }).remote).toThrow(/cannot get property "remote" without inject/)
    },
  })

  await ctx.plugin({ inject, apply })
  expect(registrations.map(item => item.name)).toEqual(expect.arrayContaining(['settings.section', 'settings.section.icon']))
  expect(served).toEqual([['dsh-story-weaver']])
  const section = registrations.find(item => item.name === 'settings.section')
  expect(section?.options).toMatchObject({ id: 'dsh-story-weaver', order: 65, locale: 'dsh-story' })
  const loadCatalog = section?.options.inject?.().loadCatalog
  if (loadCatalog === undefined) throw new Error('settings.section did not inject loadCatalog')
  await expect(loadCatalog()).resolves.toEqual(catalog)
})

test('a real Cordis context waits for a late configForms and reads a missing remote.models service through remote', async () => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  const registrations: Registration[] = []
  const served: string[][] = []
  await provideService(ctx, 'slots', realSlots(registrations))
  await provideService(ctx, 'locale', realLocale())
  await provideService(ctx, 'uiSession', {})
  // Only the older aggregate service exists here, so the catalog proves the fallback path.
  await provideService(ctx, 'remote', { models: { catalog: async () => ({ ok: true, value: catalog }) } })

  await ctx.plugin({ inject, apply })
  expect(registrations.map(item => item.name)).toEqual(Array.from({ length: 5 }, () => 'tool.call.toolview'))
  expect(registrations.some(item => item.name === 'settings.section' || item.name === 'settings.section.icon')).toBe(false)

  await provideService(ctx, 'configForms', realConfigForms(served))
  await settle(() => registrations.some(item => item.name === 'settings.section'), 'the delayed settings section')
  expect(registrations.filter(item => item.name === 'settings.section')).toHaveLength(1)
  expect(registrations.filter(item => item.name === 'settings.section.icon')).toHaveLength(1)
  expect(served).toEqual([['dsh-story-weaver']])
  const loadCatalog = registrations.find(item => item.name === 'settings.section')?.options.inject?.().loadCatalog
  if (loadCatalog === undefined) throw new Error('delayed settings section did not inject loadCatalog')
  await expect(loadCatalog()).resolves.toEqual(catalog)
})

function translator(dictionary: Record<string, string>): StorySettingsProps['t'] {
  return key => {
    const message = dictionary[key]
    if (message === undefined) throw new Error(`Unknown locale key ${key}`)
    return message
  }
}

function elementNodes(node: unknown): { type: unknown; props: Record<string, unknown> }[] {
  if (Array.isArray(node)) return node.flatMap(elementNodes)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [{ type: node.type, props: node.props }, ...elementNodes(node.props.children)]
}

function presetButtons(node: unknown) {
  const view = elementNodes(node)
  const actions = view.find(item => item.props['data-pacing-preset-actions'] === 'true')
  return {
    actionsStyle: actions?.props.style as { display?: string; gridTemplateColumns?: string } | undefined,
    buttons: view.filter(item => item.type === 'button' && item.props['data-pacing-preset'] !== undefined),
  }
}

function buttonText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(buttonText).join('')
  if (!isValidElement<Record<string, unknown>>(node)) return ''
  return buttonText(node.props.children)
}

function clickPreset(node: { props: Record<string, unknown> } | undefined) {
  if (node === undefined || typeof node.props.onClick !== 'function') throw new Error('missing pacing preset action')
  node.props.onClick()
}

interface Registration {
  name: string
  options: { id?: string; order?: number; locale?: string; key?: string; label?: () => string; inject?: () => { loadCatalog?: () => Promise<unknown> } }
  label: () => string
}

function settingsHarness(options: { forms: boolean; whileServed: boolean; catalog?: { ok: boolean; value?: unknown; error?: unknown } }) {
  const registrations: Registration[] = []
  const listeners = new Map<string, (() => void)[]>()
  const served: string[][] = []
  let locale: 'zh' | 'en' = 'zh'
  let sectionMounts = 0
  let bindCalls = 0
  const slots = {
    inject: (_name: string, callback: () => (() => void) | void) => {
      const dispose = callback()
      return () => dispose?.()
    },
    register: (entry: Registration['options'] & { name: string }, _component: unknown) => {
      if (entry.name === 'settings.section') sectionMounts += 1
      const record: Registration = { name: entry.name, options: entry, label: () => entry.label?.() ?? '' }
      registrations.push(record)
      return () => {
        const index = registrations.indexOf(record)
        if (index >= 0) registrations.splice(index, 1)
      }
    },
  }
  const configForms = options.forms ? {
    get: () => ({ id: 'dsh-story-weaver' }),
    whileServed: options.whileServed ? (namespaces: readonly string[], register: () => () => void) => {
      served.push([...namespaces])
      const dispose = register()
      return dispose
    } : undefined,
  } : undefined
  const ctx = {
    effect: (callback: () => (() => void) | void) => callback(),
    on: (event: string, listener: () => void) => {
      const list = listeners.get(event) ?? []
      list.push(listener)
      listeners.set(event, list)
      return () => {}
    },
    get: (name: string) => name === 'configForms' ? configForms : name === 'remote.models' ? remote.models : name === 'remote' ? remote : undefined,
    locale: {
      register: () => () => {},
      bind: (namespace: string) => {
        expect(namespace).toBe('dsh-story')
        return (key: string) => {
          bindCalls += 1
          const dictionary = (locale === 'zh' ? zh : en) as Record<string, string>
          return dictionary[key] ?? key
        }
      },
    },
    slots,
  }
  const remote = {
    models: {
      catalog: async () => options.catalog ?? { ok: true, value: catalog },
    },
  }
  return {
    ctx: ctx as never,
    registrations,
    served,
    get locale() { return locale },
    set locale(next: 'zh' | 'en') { locale = next },
    get sectionMounts() { return sectionMounts },
    get bindCalls() { return bindCalls },
    emit(event: string) { for (const listener of listeners.get(event) ?? []) listener() },
    injected: () => registrations.find(item => item.name === 'settings.section')?.options.inject?.(),
  }
}

/**
 * Provide a Host/Client service from its own plugin fiber, as DSH does.
 *
 * A root-level `ctx.provide()` is fiber-less and keeps the unchecked root access path,
 * so only a provision owned by a plugin fiber exercises strict injection.
 */
async function provideService(ctx: Context, name: string, value: unknown): Promise<void> {
  await ctx.plugin({
    name: `provide-${name}`,
    inject: [],
    apply(provider: Context) {
      const provide = provider.provide as unknown as (name: string, value?: unknown) => () => void
      provide(name, value)
    },
  })
}

/** Minimal slot registry recording every registration in order. */
function realSlots(registrations: Registration[]) {
  return {
    inject: (_name: string, callback: () => (() => void) | void) => {
      const dispose = callback()
      return () => { dispose?.() }
    },
    register: (entry: Registration['options'] & { name: string }, _component: unknown) => {
      const record: Registration = { name: entry.name, options: entry, label: () => entry.label?.() ?? '' }
      registrations.push(record)
      return () => {
        const index = registrations.indexOf(record)
        if (index >= 0) registrations.splice(index, 1)
      }
    },
  }
}

/** Minimal locale service that resolves copy from the real Chinese dictionary like the host does. */
function realLocale() {
  return {
    register: () => () => {},
    bind: () => (key: string) => (zh as Record<string, string>)[key] ?? key,
  }
}

/** Minimal config-forms service: one served namespace and the section gate the client waits on. */
function realConfigForms(served: string[][]) {
  return {
    get: () => ({ id: 'dsh-story-weaver' }),
    whileServed: (namespaces: readonly string[], register: () => () => void) => {
      served.push([...namespaces])
      return register()
    },
  }
}

/** Await a Cordis fiber transition without assuming how many microtasks it needs. */
async function settle(predicate: () => boolean, label: string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (predicate()) return
    await new Promise<void>(resolve => { setTimeout(resolve, 0) })
  }
  throw new Error(`timed out waiting for ${label}`)
}
