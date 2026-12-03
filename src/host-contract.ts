/**
 * Exact host package versions this plugin may load on. Not a range: every entry names one package version whose
 * module export was resolved, never a release family. `0.2.2-rc.3` is the development target the test suite runs
 * against. `0.2.3-alpha.2` is the desktop runtime this release is installed into; it is exercised by the release
 * acceptance run, so a new entry must come with that run and not from a range check.
 */
import { createRequire } from 'node:module'

export const VERIFIED_DSH_SUBAGENT_VERSION = '0.2.2-rc.3'

/** Every accepted host package version, newest last. Loading requires an exact membership match. */
export const VERIFIED_DSH_SUBAGENT_VERSIONS: readonly string[] = [VERIFIED_DSH_SUBAGENT_VERSION, '0.2.3-alpha.2']

const require = createRequire(import.meta.url)

/**
 * Read the version of the `@deepseek-ai/dsh-subagent` package Node resolves for this plugin.
 * That package exports `./package.json`. There is no documented DSH application version on the
 * live `subagents` service; `startActivation` existing does not identify a release.
 * @returns The resolved package version, or an empty string when the package cannot be read.
 */
export function resolvedSubagentPackageVersion(): string {
  try {
    const pkg = require('@deepseek-ai/dsh-subagent/package.json') as { version?: unknown }
    return typeof pkg.version === 'string' ? pkg.version : ''
  } catch {
    return ''
  }
}

/** The minimum live service shape checked before any writing storage or child is opened. */
export interface HostSubagentService { start?: unknown; startActivation?: unknown }

/**
 * Reject a host that is not the verified subagent package, or whose live service is not that contract.
 * @param subagentVersion - Version string from {@link resolvedSubagentPackageVersion}.
 * @param subagents - The loaded service, when the host mounted one.
 * @param agents - The loaded agent registry, required before a local child can be captured.
 */
export function assertVerifiedDshHost(subagentVersion: string, subagents: HostSubagentService | undefined, agents: unknown): void {
  const resolved = subagentVersion === '' ? 'unresolved' : JSON.stringify(subagentVersion)
  if (!VERIFIED_DSH_SUBAGENT_VERSIONS.includes(subagentVersion)) {
    throw new Error(`dsh-story-weaver requires the resolved @deepseek-ai/dsh-subagent package to be one of ${VERIFIED_DSH_SUBAGENT_VERSIONS.join(', ')}. Resolved ${resolved}. The package.json export identifies that module only; it is not a DSH application version, and startActivation existing does not identify a release.`)
  }
  if (subagents === undefined || typeof subagents.startActivation !== 'function' || typeof subagents.start === 'function') {
    throw new Error(`The loaded subagents service does not match the verified ${subagentVersion} contract: startActivation must be a function and start must be absent. This shape check does not identify any other DSH release.`)
  }
  if (agents === undefined) throw new Error(`dsh-story-weaver requires the host agents service on DSH ${subagentVersion} before writing storage opens.`)
}
