/** Browser contributions for Story previews, live writing-stage deliveries and the settings page. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-tool/client'
import type { ConfigForm, ConfigForms } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import type { ModelCatalog } from '@deepseek-ai/dsh-api-settings-controller/types'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import { StoryPreview } from './StoryPreview.tsx'
import { StoryRun } from './StoryRun.tsx'
import { StorySettings, StorySettingsIcon } from './StorySettings.tsx'
import { en, NS, zh } from './locales.ts'

/** Host-provided Client services used by this contribution. Settings and remote are optional so older hosts still load. */
export const inject = ['slots', 'locale', 'uiSession']

/** The Client Remote namespace this page reads the host model catalog from. */
interface ModelsRemote {
  readonly catalog?: () => Promise<RemoteResult<ModelCatalog>>
}

/** Only `remote` is optional here: `configForms` and `remote.models` are read by name through `ctx.get`. */
interface SettingsHost {
  readonly remote?: { readonly models?: ModelsRemote }
}

/**
 * Register localized preview and live-stage cards, and the settings page when the host serves this plugin's config.
 * @param ctx - Client context owning dictionary and slot-registration disposal.
 */
export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-story: document dictionaries')
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
    { name: 'tool.call.toolview', key: 'story_preview', locale: NS }, StoryPreview,
  ))
  for (const key of ['story_write', 'story_update', 'story_revise', 'story_resume']) {
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
      { name: 'tool.call.toolview', key, locale: NS }, StoryRun,
    ))
  }
  registerSettingsSection(ctx)
}

function registerSettingsSection(ctx: Context): void {
  const present = readConfigForms(ctx)
  if (present !== undefined) {
    mountSettings(ctx, present)
    return
  }
  // Desktop may load dsh-client-ui-settings after this plugin. Wait for it instead of missing the page.
  const injectable = ctx as Context & { inject?: (deps: readonly string[], callback: (child: Context) => void) => void }
  if (typeof injectable.inject !== 'function') return
  injectable.inject(['configForms'], child => {
    const forms = readConfigForms(child)
    if (forms !== undefined) mountSettings(child, forms)
  })
}

function mountSettings(ctx: Context, configForms: ConfigForms): void {
  const loadCatalog = async (): Promise<ModelCatalog | undefined> => {
    const call = readModelsRemote(ctx)?.catalog
    if (call === undefined) return undefined
    const result = await call()
    return result.ok ? result.value : undefined
  }
  const configForm = (): ConfigForm<Record<string, unknown>> => configForms.get('dsh-story-weaver')
  const mountSection = () => ctx.slots.register({
    name: 'settings.section',
    id: 'dsh-story-weaver',
    order: 65,
    locale: NS,
    label: () => ctx.locale.bind(NS)('settings.nav'),
    inject: () => ({ configForm: configForm(), loadCatalog }),
  }, StorySettings)
  const mountIcon = () => ctx.slots.register({
    name: 'settings.section.icon',
    id: 'dsh-story-weaver',
  }, StorySettingsIcon)
  const watchSection = () => {
    let dispose = mountSection()
    const stopLocale = ctx.on('locale/change', () => {
      dispose()
      dispose = mountSection()
    })
    return () => { stopLocale(); dispose() }
  }
  const register = () => {
    const stopSection = ctx.slots.inject('settings.section', watchSection)
    const stopIcon = ctx.slots.inject('settings.section.icon', mountIcon)
    return () => { stopSection(); stopIcon() }
  }
  if (typeof configForms.whileServed === 'function') {
    ctx.effect(() => configForms.whileServed(['dsh-story-weaver'], register))
    return
  }
  register()
}

function readConfigForms(ctx: Context): ConfigForms | undefined {
  // Strict Cordis rejects `ctx.configForms` unless it is declared in `inject`;
  // reading by name resolves the same provision and is simply undefined when absent.
  return ctx.get('configForms') as ConfigForms | undefined
}

/** Read the model-catalog call without touching the `remote` accessor directly. */
function readModelsRemote(ctx: Context): ModelsRemote | undefined {
  // 0.3.0 mounts each Remote namespace as `remote.<namespace>`. `models/catalog` takes no arguments.
  const models = ctx.get('remote.models') as ModelsRemote | undefined
  if (models !== undefined) return models
  // The aggregate `ctx.remote.models` is the same namespace when a host or test only serves `remote`.
  try {
    return (ctx.get('remote') as SettingsHost['remote'] | undefined)?.models
  } catch {
    return undefined
  }
}
