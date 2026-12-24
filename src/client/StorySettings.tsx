/** Native settings page for per-stage writing models, effort and execution limits. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import type { ConfigForm, SettingsSectionIconOwnerProps, SettingsSectionOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { ModelCatalog } from '@deepseek-ai/dsh-api-settings-controller/types'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS, StoryPreviewKey } from './locales.ts'
import type { OutlineReviewPause } from '../outline-pause.ts'
import type { PacingPreset } from '../pacing-preset.ts'
import {
  SETTINGS_STAGE_ROLES, applyPacingPreset, availableEffortsForRole, buildResetSettingsOps, buildSettingsMutationOps, draftFromConfig,
  isDraftDirty, modelSelectionKey, parseModelSelectionKey, validateStorySettingsDraft,
  type EffortAvailability, type SettingsStageRole, type StoryModelCatalog, type StoryModelRoute, type StorySettingsDraft,
} from './settings-model.ts'

/** Injected form, catalog loader, shell close and localized copy. */
export type StorySettingsProps = SettingsSectionOwnerProps & PropsLocale<typeof NS> & {
  readonly configForm: ConfigForm<Record<string, unknown>>
  readonly loadCatalog: () => Promise<ModelCatalog | undefined>
}

const pageStyle: CSSProperties = {
  display: 'grid', gap: 16, minWidth: 0, color: 'var(--dsw-alias-label-primary)',
  fontSize: 13, lineHeight: '20px',
}
const cardStyle: CSSProperties = {
  display: 'grid', gap: 14, padding: 16, borderRadius: 12,
  background: 'var(--dsw-alias-bg-layer-2)', border: '0.5px solid var(--dsw-alias-border-l4)',
}
const headerRow: CSSProperties = { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }
const titleStyle: CSSProperties = { margin: 0, fontSize: 18, lineHeight: '26px', fontWeight: 600 }
const hintStyle: CSSProperties = { margin: '4px 0 0', color: 'var(--dsw-alias-label-secondary)', fontSize: 12, lineHeight: '18px' }
const sectionTitle: CSSProperties = { margin: 0, fontSize: 14, lineHeight: '22px', fontWeight: 600 }
// `lineHeight: 'normal'` is deliberate: inheriting the page's fixed 20px line box breaks the
// native vertical centring of `<select>` text in Chromium/Electron.
const controlStyle: CSSProperties = {
  boxSizing: 'border-box', height: 32, width: '100%', minWidth: 0, padding: '0 10px',
  border: '0.5px solid var(--dsw-alias-border-l4)', borderRadius: 'var(--dsw-radius-md)',
  background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
  fontFamily: 'inherit', fontSize: 13, lineHeight: 'normal',
}
const secondaryButton: CSSProperties = {
  height: 32, padding: '0 12px', border: '0.5px solid var(--dsw-alias-border-l4)', borderRadius: 'var(--dsw-radius-md)',
  background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', cursor: 'pointer',
  whiteSpace: 'nowrap', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
}
const primaryButton: CSSProperties = {
  height: 32, padding: '0 14px', border: 'none', borderRadius: 'var(--dsw-radius-md)',
  background: 'var(--dsw-alias-button-primary-fill)', color: 'var(--dsw-alias-label-primary-foreground)',
  font: 'inherit', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
}
const selectLabelStyle: CSSProperties = {
  flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  fontSize: 13, lineHeight: '18px',
}
const fieldLabel: CSSProperties = { display: 'grid', gap: 2, minWidth: 0 }
const fieldName: CSSProperties = { fontSize: 13, lineHeight: '20px' }
const fieldHint: CSSProperties = { color: 'var(--dsw-alias-label-tertiary)', fontSize: 12, lineHeight: '16px' }

const ROLE_COPY: Record<SettingsStageRole, { readonly title: StoryPreviewKey; readonly hint: StoryPreviewKey }> = {
  settings: { title: 'settings.role.settings', hint: 'settings.role.settings.hint' },
  planning: { title: 'settings.role.planning', hint: 'settings.role.planning.hint' },
  body: { title: 'settings.role.body', hint: 'settings.role.body.hint' },
  polish: { title: 'settings.role.polish', hint: 'settings.role.polish.hint' },
  review: { title: 'settings.role.review', hint: 'settings.role.review.hint' },
  continuity: { title: 'settings.role.continuity', hint: 'settings.role.continuity.hint' },
}

/**
 * Platform rhythms shown above the chapter-word inputs.
 * A named preset fills its recommended bounds; `custom` leaves the typed range alone.
 * Pressed state follows `pacingPreset`, so a later hand edit can keep the rhythm.
 */
const PACING_PRESET_CARDS = [
  { id: 'fast-payoff', titleKey: 'settings.limits.pacingPreset.fast-payoff', metaKey: 'settings.limits.pacingPreset.fast-payoff.meta', hintKey: 'settings.limits.pacingPreset.fast-payoff.hint' },
  { id: 'concept-serial', titleKey: 'settings.limits.pacingPreset.concept-serial', metaKey: 'settings.limits.pacingPreset.concept-serial.meta', hintKey: 'settings.limits.pacingPreset.concept-serial.hint' },
  { id: 'suspense-drama', titleKey: 'settings.limits.pacingPreset.suspense-drama', metaKey: 'settings.limits.pacingPreset.suspense-drama.meta', hintKey: 'settings.limits.pacingPreset.suspense-drama.hint' },
  { id: 'custom', titleKey: 'settings.limits.pacingPreset.custom', metaKey: 'settings.limits.pacingPreset.custom.meta', hintKey: 'settings.limits.pacingPreset.custom.hint' },
] as const satisfies readonly {
  readonly id: PacingPreset
  readonly titleKey: StoryPreviewKey
  readonly metaKey: StoryPreviewKey
  readonly hintKey: StoryPreviewKey
}[]

const SWITCHES = [
  ['aiToneBlocking', 'settings.switch.aiToneBlocking'],
  ['researchEnabled', 'settings.switch.researchEnabled'],
  ['reuseSettingsSnapshot', 'settings.switch.reuseSettingsSnapshot'],
  ['plantLedger', 'settings.switch.plantLedger'],
  ['hookRotation', 'settings.switch.hookRotation'],
  ['openingIn50', 'settings.switch.openingIn50'],
  ['characterSheet', 'settings.switch.characterSheet'],
  ['sceneCast', 'settings.switch.sceneCast'],
  ['characterReview', 'settings.switch.characterReview'],
  ['bodyPatchFallback', 'settings.switch.bodyPatchFallback'],
] as const

/**
 * Visual shell of a select: a flex row that owns the border, background and focus ring.
 * Chromium drops the native picker icon into a second line once `appearance: none` and `display: block`
 * are combined, so the real control is kept transparent on top while this shell paints the value.
 */
function selectShellStyle(disabled: boolean, focused: boolean): CSSProperties {
  return {
    position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    boxSizing: 'border-box', height: 32, width: '100%', minWidth: 0, padding: '0 10px',
    border: '0.5px solid var(--dsw-alias-border-l4)', borderRadius: 'var(--dsw-radius-md)',
    background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
    opacity: disabled ? 0.55 : 1,
    ...(focused ? { outline: '1.5px solid var(--dsw-alias-brand-primary)', outlineOffset: -1 } : {}),
  }
}

/** The transparent native `<select>` stretched over the shell, keeping native menus, keyboard nav and `<optgroup>`. */
function selectOverlayStyle(disabled: boolean): CSSProperties {
  return {
    position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, margin: 0, padding: 0, border: 0,
    cursor: disabled ? 'default' : 'pointer', fontFamily: 'inherit', fontSize: 13,
  }
}

/**
 * Native `<select>` rendered as a transparent overlay under a flex-painted value and chevron.
 * @param props - Accessible label, visible value text, value, disabled state, change handler and option children.
 * @returns The shell with centred value and chevron, plus the invisible real select that handles interaction.
 */
function SelectControl({ ariaLabel, title, value, displayLabel, disabled = false, onChange, children }: {
  readonly ariaLabel: string
  readonly title?: string
  readonly value: string
  readonly displayLabel: string
  readonly disabled?: boolean
  readonly onChange?: (value: string) => void
  readonly children: ReactNode
}): ReactElement {
  const [focused, setFocused] = useState(false)
  return <span style={selectShellStyle(disabled, focused)}>
    <span aria-hidden="true" style={selectLabelStyle}>{displayLabel}</span>
    <svg aria-hidden="true" width={12} height={12} viewBox="0 0 12 12" fill="none"
      style={{ flex: '0 0 auto', color: 'var(--dsw-alias-label-secondary)' }}>
      <path d="m2.75 4.5 3.25 3.25 3.25-3.25" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    <select disabled={disabled} value={value} aria-label={ariaLabel} title={title}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onChange={event => onChange?.(event.target.value)} style={selectOverlayStyle(disabled)}>
      {children}
    </select>
  </span>
}

/**
 * Render the Story Weaver settings section.
 * @param props - Host form, catalog loader and localized copy. `close` stays available to the shell.
 * @returns The editable page. Writes go through one atomic configForms mutation.
 */
export function StorySettings({ configForm, loadCatalog, t }: StorySettingsProps): ReactElement {
  const snapshot = useSyncExternalStore(
    listener => configForm.subscribe(listener),
    () => configForm.getSnapshot(),
    () => configForm.getSnapshot(),
  )
  const base = useMemo(() => draftFromConfig(snapshot.value), [snapshot])
  const [draft, setDraft] = useState(base)
  const [advanced, setAdvanced] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | undefined>()
  const [catalog, setCatalog] = useState<ModelCatalog | undefined>()
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [refreshTick, setRefreshTick] = useState(0)
  const adoptNext = useRef(false)
  const previousBase = useRef(base)

  useEffect(() => {
    const previous = previousBase.current
    previousBase.current = base
    setDraft(current => {
      if (adoptNext.current || !isDraftDirty(current, previous)) {
        adoptNext.current = false
        return base
      }
      return current
    })
  }, [base])

  useEffect(() => {
    let cancelled = false
    setCatalogState('loading')
    void loadCatalog().then(value => {
      if (cancelled) return
      setCatalog(value)
      setCatalogState(value === undefined ? 'failed' : 'ready')
    }).catch(() => {
      if (!cancelled) { setCatalog(undefined); setCatalogState('failed') }
    })
    return () => { cancelled = true }
  }, [loadCatalog, refreshTick])

  const locked = saving || snapshot.status !== 'ready' || !snapshot.writable
  const dirty = isDraftDirty(draft, base)
  const error = validateStorySettingsDraft(draft)
  const statusText = snapshot.status === 'loading' ? t('settings.loading')
    : snapshot.status === 'unavailable' ? t('settings.unavailable')
      : snapshot.writable ? t('settings.writable') : t('settings.readonly')

  function update(patch: Partial<StorySettingsDraft>): void {
    setNotice(undefined)
    setDraft(current => ({ ...current, ...patch }))
  }

  function changeModel(role: SettingsStageRole, key: string): void {
    const route = parseModelSelectionKey(key)
    setNotice(undefined)
    setDraft(current => {
      const availability = availableEffortsForRole(role, route, catalog)
      const effort = current.efforts[role] ?? 'default'
      // Following the session, or a model that does not advertise the old effort, must fall back to the model default.
      const keep = effort === 'default' || (route !== 'inherit' && availability.options.includes(effort))
      return {
        ...current,
        models: { ...current.models, [role]: route },
        efforts: keep ? current.efforts : { ...current.efforts, [role]: 'default' },
      }
    })
  }

  async function persist(ops: readonly ReturnType<typeof buildSettingsMutationOps>[number][], requireValid: boolean): Promise<void> {
    if (requireValid && error !== null) {
      setNotice({ tone: 'error', text: t(error as 'settings.error.words') })
      return
    }
    if (ops.length === 0) {
      setNotice({ tone: 'ok', text: t('settings.status.saved') })
      return
    }
    setSaving(true)
    setNotice(undefined)
    adoptNext.current = true
    try {
      const accepted = await configForm.mutate(ops, snapshot.revision)
      if (!accepted) adoptNext.current = false
      setNotice(accepted ? { tone: 'ok', text: t('settings.status.saved') } : { tone: 'error', text: t('settings.status.save-failed') })
    } catch {
      adoptNext.current = false
      setNotice({ tone: 'error', text: t('settings.status.save-failed') })
    } finally {
      setSaving(false)
    }
  }

  return <section data-settings="dsh-story-weaver" style={pageStyle}>
    <header style={headerRow}>
      <div style={{ minWidth: 0 }}>
        <h2 style={titleStyle}>{t('settings.title')}</h2>
        <p style={hintStyle}>{t('settings.summary')}</p>
      </div>
      <span role="status" style={pillStyle(snapshot.status === 'ready' && snapshot.writable)}>{statusText}</span>
    </header>

    <section style={cardStyle}>
      <div style={headerRow}>
        <div style={{ minWidth: 0 }}>
          <h3 style={sectionTitle}>{t('settings.models.title')}</h3>
          <p style={hintStyle}>{t('settings.models.hint')}</p>
        </div>
        <button type="button" style={secondaryButton} disabled={catalogState === 'loading'} onClick={() => setRefreshTick(tick => tick + 1)}>
          {catalogState === 'loading' ? t('settings.refreshing') : t('settings.refresh')}
        </button>
      </div>
      {catalogState === 'failed' && <p role="status" style={{ ...hintStyle, margin: 0, color: 'var(--dsw-alias-label-secondary)' }}>{t('settings.catalog-failed')}</p>}
      <div style={{ display: 'grid', minWidth: 0 }}>
        <div style={roleGridStyle(false)}>
          <span style={columnHead}>{t('settings.column.role')}</span>
          <span style={columnHead}>{t('settings.model.label')}</span>
          <span style={columnHead}>{t('settings.effort.label')}</span>
        </div>
        {SETTINGS_STAGE_ROLES.map(role => (
          <RoleRow key={role} role={role} draft={draft} catalog={catalog} locked={locked} dimmed={role === 'polish' && !draft.polishEnabled}
            onModel={key => changeModel(role, key)} onEffort={effort => update({ efforts: { ...draft.efforts, [role]: effort } })} t={t} />
        ))}
      </div>
    </section>

    <section style={cardStyle}>
      <h3 style={sectionTitle}>{t('settings.limits.title')}</h3>
      <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
        <PacingPresets draft={draft} locked={locked} onChange={update} t={t} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
          <NumberField label={t('settings.limits.minChapterWords')} hint={t('settings.limits.words.hint')} value={draft.minChapterWords} disabled={locked}
            onChange={value => update({ minChapterWords: value })} />
          <NumberField label={t('settings.limits.maxChapterWords')} hint={t('settings.limits.words.hint')} value={draft.maxChapterWords} disabled={locked}
            onChange={value => update({ maxChapterWords: value })} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(124px, 1fr))', gap: 12 }}>
          <NumberField label={t('settings.limits.stageTimeoutMinutes')} hint={t('settings.limits.timeout.hint')} unit={t('settings.limits.stageTimeoutMinutes.unit')}
            value={draft.stageTimeoutMinutes} disabled={locked} onChange={value => update({ stageTimeoutMinutes: value })} />
          <NumberField label={t('settings.limits.maxRepairAttempts')} hint={t('settings.limits.repair.hint')} value={draft.maxRepairAttempts} disabled={locked}
            onChange={value => update({ maxRepairAttempts: value })} />
          <NumberField label={t('settings.limits.maxParallelStages')} hint={t('settings.limits.parallel.hint')} value={draft.maxParallelStages} disabled={locked}
            onChange={value => update({ maxParallelStages: value })} />
        </div>
        <label style={fieldLabel}>
          <span style={fieldName}>{t('settings.limits.outlineReviewPause')}</span>
          <SelectControl disabled={locked} value={draft.outlineReviewPause}
            ariaLabel={t('settings.limits.outlineReviewPause')}
            displayLabel={t(`settings.limits.outlineReviewPause.${draft.outlineReviewPause}`)}
            onChange={value => update({ outlineReviewPause: value as OutlineReviewPause })}>
            <option value="all">{t('settings.limits.outlineReviewPause.all')}</option>
            <option value="settings">{t('settings.limits.outlineReviewPause.settings')}</option>
            <option value="book-outline">{t('settings.limits.outlineReviewPause.book-outline')}</option>
            <option value="chapter-outline">{t('settings.limits.outlineReviewPause.chapter-outline')}</option>
            <option value="none">{t('settings.limits.outlineReviewPause.none')}</option>
          </SelectControl>
          <span style={fieldHint}>{t('settings.limits.outlineReviewPause.hint')}</span>
        </label>
        <div data-polish-toggle="true" style={{ display: 'grid', gap: 2, paddingTop: 10, borderTop: '0.5px solid var(--dsw-alias-border-l4)' }}>
          <SwitchRow label={t('settings.limits.polishEnabled')} checked={draft.polishEnabled} disabled={locked}
            onChange={checked => update({ polishEnabled: checked })} />
          <span style={fieldHint}>{t('settings.limits.polishEnabled.hint')}</span>
        </div>
      </div>
    </section>

    <section style={cardStyle}>
      <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(open => !open)} style={{
        ...headerRow, width: '100%', padding: 0, border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', textAlign: 'left',
      }}>
        <span style={sectionTitle}>{t('settings.advanced.title')}</span>
        <span style={{ color: 'var(--dsw-alias-label-secondary)', fontSize: 12 }}>{advanced ? t('settings.advanced.collapse') : t('settings.advanced.expand')}</span>
      </button>
      {advanced && <>
        <label style={fieldLabel}>
          <span style={fieldName}>{t('settings.advanced.aiToneRepairFloor')}</span>
          <SelectControl disabled={locked} value={draft.aiToneRepairFloor}
            ariaLabel={t('settings.advanced.aiToneRepairFloor')}
            displayLabel={t(`settings.advanced.aiToneRepairFloor.${draft.aiToneRepairFloor}`)}
            onChange={value => update({ aiToneRepairFloor: value as StorySettingsDraft['aiToneRepairFloor'] })}>
            <option value="heavy">{t('settings.advanced.aiToneRepairFloor.heavy')}</option>
            <option value="notice">{t('settings.advanced.aiToneRepairFloor.notice')}</option>
            <option value="hint">{t('settings.advanced.aiToneRepairFloor.hint')}</option>
          </SelectControl>
        </label>
        <label style={fieldLabel}>
          <span style={fieldName}>{t('settings.advanced.previewDirectory')}</span>
          <span style={fieldHint}>{t('settings.advanced.previewDirectory.hint')}</span>
          <input style={controlStyle} disabled={locked} value={draft.previewDirectory} spellCheck={false}
            onChange={event => update({ previewDirectory: event.target.value })} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
          {SWITCHES.map(([key, label]) => <SwitchRow key={key} label={t(label)} checked={draft[key]} disabled={locked}
            onChange={checked => update({ [key]: checked })} />)}
        </div>
      </>}
    </section>

    <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 32, flexWrap: 'wrap' }}>
      <div role="status" style={{ color: notice?.tone === 'error' || error !== null ? 'var(--dsw-alias-label-error)' : 'var(--dsw-alias-state-success-primary)', fontSize: 12, minWidth: 0 }}>
        {notice?.text ?? (dirty && error !== null ? t(error as 'settings.error.words') : '')}
      </div>
      <div style={{ display: 'flex', gap: 8, flex: '0 0 auto' }}>
        <button type="button" style={secondaryButton} disabled={locked} onClick={() => { void persist(buildResetSettingsOps(), false) }}>{t('settings.action.reset')}</button>
        <button type="button" style={secondaryButton} disabled={locked || !dirty} onClick={() => { setDraft(base); setNotice(undefined) }}>{t('settings.action.discard')}</button>
        <button type="button" style={{ ...primaryButton, opacity: locked || !dirty || error !== null ? 0.45 : 1 }} disabled={locked || !dirty || error !== null} onClick={() => { void persist(buildSettingsMutationOps(draft, base), true) }}>
          {saving ? t('settings.action.saving') : t('settings.action.save')}
        </button>
      </div>
    </footer>
  </section>
}

/**
 * Navigation glyph for the Story Weaver settings section.
 * @param props - Shell-requested size and selection.
 * @returns A 16-viewBox book and pen, scaled to `size`.
 */
export function StorySettingsIcon({ size, active }: SettingsSectionIconOwnerProps): ReactElement {
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="none"
    style={{ display: 'block', color: active ? 'var(--dsw-alias-brand-primary)' : 'currentColor' }}>
    <path d="M8 3.15c-.72-.42-1.72-.65-3.05-.65H2.6v9.15h2.55c1.15 0 2.05.2 2.85.68.8-.48 1.7-.68 2.85-.68H13.4V2.5h-2.35c-1.33 0-2.33.23-3.05.65Z" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" />
    <path d="M8 3.15v9.18" stroke="currentColor" strokeWidth="1.15" />
    <path d="m11.2 1.85 1.55 1.55-3.55 3.55-.85.25.25-.85 2.6-4.5Z" fill="currentColor" />
  </svg>
}

function RoleRow({ role, draft, catalog, locked, dimmed = false, onModel, onEffort, t }: {
  readonly role: SettingsStageRole
  readonly draft: StorySettingsDraft
  readonly catalog: StoryModelCatalog | undefined
  readonly locked: boolean
  /** The optional stage is switched off: the row stays editable but is visibly inactive. */
  readonly dimmed?: boolean
  readonly onModel: (key: string) => void
  readonly onEffort: (effort: string) => void
  readonly t: StorySettingsProps['t']
}): ReactElement {
  const route = draft.models[role]
  const availability = availableEffortsForRole(role, route, catalog)
  const copy = ROLE_COPY[role]
  const modelKey = modelSelectionKey(route)
  const groups = modelGroups(catalog, route, t('settings.model.custom'))
  // The shell paints the visible value, so it must resolve to the exact option label the native menu shows.
  const modelLabel = route === 'inherit' ? t('settings.model.inherit')
    : groups.flatMap(group => group.options).find(option => option.key === modelKey)?.label ?? `${route.provider} / ${route.model}`
  const current = draft.efforts[role] ?? ''
  const effort = availability.options.includes(current) ? current : 'default'
  const disabledLabel = availability.reason === 'unsupported' ? t('settings.effort.unsupported') : t('settings.effort.default')
  const disabledTitle = availability.reason === 'unsupported' ? t('settings.effort.unsupported')
    : availability.reason === 'unavailable' ? t('settings.effort.catalog-unavailable')
      : t('settings.effort.select-model-first')
  return <div style={{ ...roleGridStyle(true), ...(dimmed ? { opacity: 0.55 } : {}) }}>
    <div style={fieldLabel}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
        <span style={fieldName}>{t(copy.title)}</span>
        {dimmed && <span data-role-off="true" style={offBadgeStyle}>{t('settings.role.polish.off')}</span>}
      </span>
      <span style={fieldHint}>{t(copy.hint)}</span>
    </div>
    <SelectControl disabled={locked} value={modelKey} ariaLabel={`${t(copy.title)} ${t('settings.model.label')}`}
      displayLabel={modelLabel} onChange={onModel}>
      <option value="inherit">{t('settings.model.inherit')}</option>
      {groups.map(group => <optgroup key={group.label} label={group.label}>
        {group.options.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
      </optgroup>)}
    </SelectControl>
    {availability.supported
      ? <SelectControl disabled={locked} value={effort} ariaLabel={`${t(copy.title)} ${t('settings.effort.label')}`}
        displayLabel={effortLabel(effort, availability, t)} onChange={onEffort}>
        {availability.options.map(option => <option key={option} value={option}>{effortLabel(option, availability, t)}</option>)}
      </SelectControl>
      : <SelectControl disabled value="default" title={disabledTitle}
        ariaLabel={`${t(copy.title)} ${t('settings.effort.label')}`} displayLabel={disabledLabel}>
        <option value="default">{disabledLabel}</option>
      </SelectControl>}
  </div>
}

/**
 * Rhythm cards sitting directly above the chapter word inputs.
 * Clicking a card applies that preset. A later edit of the word fields does not clear the selection.
 * @param props - Current draft, lock state, localized copy and the draft replacement applied on click.
 * @returns A wrapping grid of four selectable cards.
 */
export function PacingPresets({ draft, locked, onChange, t }: {
  readonly draft: StorySettingsDraft
  readonly locked: boolean
  readonly onChange: (draft: StorySettingsDraft) => void
  readonly t: StorySettingsProps['t']
}): ReactElement {
  return <div data-pacing-presets="true" style={{ display: 'grid', gap: 8, minWidth: 0 }}>
    <div style={fieldLabel}>
      <span style={fieldName}>{t('settings.limits.pacingPreset')}</span>
      <span style={fieldHint}>{t('settings.limits.pacingPreset.hint')}</span>
    </div>
    <div data-pacing-preset-actions="true" style={pacingPresetGrid}>
      {PACING_PRESET_CARDS.map(preset => {
        const pressed = draft.pacingPreset === preset.id
        return <button key={preset.id} type="button" data-pacing-preset={preset.id} aria-pressed={pressed} disabled={locked}
          onClick={() => onChange(applyPacingPreset(draft, preset.id))}
          style={pacingPresetCardStyle(pressed, locked)}>
          <span style={pacingPresetTitle}>{t(preset.titleKey)}</span>
          <span style={pacingPresetMeta(pressed)}>{t(preset.metaKey)}</span>
          <span style={pacingPresetHint}>{t(preset.hintKey)}</span>
        </button>
      })}
    </div>
  </div>
}

function NumberField({ label, hint, unit, value, disabled, onChange }: {
  readonly label: string
  readonly hint: string
  readonly unit?: string
  readonly value: number
  readonly disabled: boolean
  readonly onChange: (value: number) => void
}): ReactElement {
  return <label style={fieldLabel}>
    <span style={fieldName}>{label}</span>
    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input style={controlStyle} type="number" inputMode="numeric" disabled={disabled} value={Number.isFinite(value) ? value : ''}
        onChange={event => onChange(event.target.value.trim() === '' ? Number.NaN : Number(event.target.value))} />
      {unit !== undefined && <span style={{ color: 'var(--dsw-alias-label-tertiary)', flex: '0 0 auto' }}>{unit}</span>}
    </span>
    <span style={fieldHint}>{hint}</span>
  </label>
}

function SwitchRow({ label, checked, disabled, onChange }: {
  readonly label: string
  readonly checked: boolean
  readonly disabled: boolean
  readonly onChange: (checked: boolean) => void
}): ReactElement {
  return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 32, padding: '4px 2px' }}>
    <span style={{ minWidth: 0 }}>{label}</span>
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      style={{
        boxSizing: 'border-box', position: 'relative', flexShrink: 0, width: 36, height: 20, padding: 2, border: 0, borderRadius: 999,
        background: checked ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l3)', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1,
        transition: 'transform 140ms ease, background 140ms ease',
      }}>
      <span style={{
        display: 'block', width: 16, height: 16, borderRadius: 999, background: 'var(--dsw-alias-label-primary-foreground)',
        transform: checked ? 'translateX(16px)' : 'none', transition: 'transform 140ms ease, background 140ms ease',
      }} />
    </button>
  </div>
}

function modelGroups(catalog: StoryModelCatalog | undefined, route: StoryModelRoute, customLabel: string): { label: string; options: { key: string; label: string }[] }[] {
  const groups = (catalog?.groups ?? []).flatMap(group => {
    const options = group.models.map(model => ({ key: modelSelectionKey({ provider: group.id, model: model.id }), label: model.name && model.name.trim().length > 0 ? model.name : model.id }))
    return options.length === 0 ? [] : [{ label: group.name && group.name.trim().length > 0 ? group.name : group.id, options }]
  })
  if (route !== 'inherit' && !groups.some(group => group.options.some(option => option.key === modelSelectionKey(route)))) {
    groups.push({ label: customLabel, options: [{ key: modelSelectionKey(route), label: `${route.provider} / ${route.model}` }] })
  }
  return groups
}

function effortLabel(option: string, availability: EffortAvailability, t: StorySettingsProps['t']): string {
  if (option === 'default') return availability.defaultLabel === undefined ? t('settings.effort.default') : t('settings.effort.default-named', { effort: availability.defaultLabel })
  const declared = availability.labels?.[option]
  if (declared !== undefined) return declared
  if (option === 'inherit') return t('settings.effort.inherit')
  if (option === 'low' || option === 'medium' || option === 'high' || option === 'max') return t(`settings.effort.${option}`)
  return option
}

const pacingPresetGrid: CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 8, minWidth: 0,
}
const pacingPresetTitle: CSSProperties = {
  fontSize: 13, lineHeight: '20px', fontWeight: 600, overflowWrap: 'anywhere',
}
const pacingPresetHint: CSSProperties = {
  color: 'var(--dsw-alias-label-tertiary)', fontSize: 12, lineHeight: '16px', whiteSpace: 'normal', overflowWrap: 'anywhere',
}

function pacingPresetMeta(pressed: boolean): CSSProperties {
  return {
    color: pressed ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-secondary)',
    fontSize: 12, lineHeight: '16px', overflowWrap: 'anywhere',
  }
}

function pacingPresetCardStyle(pressed: boolean, disabled: boolean): CSSProperties {
  return {
    boxSizing: 'border-box', display: 'grid', gap: 3, alignContent: 'start', minWidth: 0, width: '100%',
    padding: '10px 12px', textAlign: 'left', borderRadius: 12, font: 'inherit',
    border: pressed ? '1.5px solid var(--dsw-alias-brand-primary)' : '0.5px solid var(--dsw-alias-border-l4)',
    background: pressed ? 'var(--dsw-alias-bg-layer-2)' : 'var(--dsw-alias-bg-layer-1)',
    color: 'var(--dsw-alias-label-primary)',
    boxShadow: pressed ? '0 0 0 1px var(--dsw-alias-brand-primary)' : 'none',
    cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1,
  }
}

const columnHead: CSSProperties = { fontSize: 12, lineHeight: '16px', color: 'var(--dsw-alias-label-tertiary)' }
/** Compact `off` marker beside a disabled optional stage's title. */
const offBadgeStyle: CSSProperties = {
  flex: '0 0 auto', padding: '0 6px', borderRadius: 999, fontSize: 11, lineHeight: '16px',
  color: 'var(--dsw-alias-label-tertiary)', border: '0.5px solid var(--dsw-alias-border-l4)',
}

function roleGridStyle(divided: boolean): CSSProperties {
  return {
    display: 'grid', gridTemplateColumns: 'minmax(112px, 0.9fr) minmax(160px, 1.45fr) minmax(112px, 0.8fr)',
    gap: 10, alignItems: 'center', minWidth: 0,
    ...(divided ? { borderTop: '0.5px solid var(--dsw-alias-border-l4)', padding: '10px 0' } : { paddingBottom: 6 }),
  }
}

function pillStyle(ready: boolean): CSSProperties {
  return {
    flex: '0 0 auto', height: 24, padding: '0 8px', borderRadius: 999, display: 'inline-flex', alignItems: 'center',
    border: '0.5px solid var(--dsw-alias-border-l4)', background: 'var(--dsw-alias-bg-layer-3)',
    color: ready ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-label-secondary)', fontSize: 12,
  }
}
