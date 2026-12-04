/**
 * Host package version range this plugin may load on. The gate is the release family, not one package version:
 * anything from `0.2.2-rc.3` below `0.3.0-0` is accepted, so a host patch or prerelease bump no longer has to
 * ship a new plugin release. `VERIFIED_DSH_SUBAGENT_VERSIONS` stays as the actively tested baselines, never as
 * the loading gate. The comparison is handwritten semver (no dependency) and orders prereleases correctly:
 * `0.2.2-rc.3 < 0.2.2-rc.5 < 0.2.2 < 0.2.3-alpha.1 < 0.2.3 < 0.3.0-alpha.1 < 0.3.0`.
 */
import { createRequire } from 'node:module'

/** The first `@deepseek-ai/dsh-subagent` version this plugin supports. */
export const MIN_DSH_SUBAGENT_VERSION = '0.2.2-rc.3'

/** The first version outside the supported family: `0.3.0-0` and everything above it is rejected. */
const MAX_DSH_SUBAGENT_VERSION_EXCLUSIVE = '0.3.0-0'

export const VERIFIED_DSH_SUBAGENT_VERSION = '0.2.2-rc.3'

/** Every host package version actually exercised by the test or release acceptance run, newest last. */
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

/** A parsed `major.minor.patch[-prerelease]` triple; build metadata is accepted and ignored, as semver requires. */
interface Semver {
  readonly core: readonly [number, number, number]
  readonly prerelease: readonly (string | number)[]
}

/** The official semver.org pattern for a full version, including the no-leading-zero rule for numeric parts. */
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

/**
 * Parse a strict semver string.
 * @param version - The candidate version, for example `0.2.3-alpha.2`.
 * @returns The parsed version, or `undefined` for an empty or non-semver string.
 */
function parseSemver(version: string): Semver | undefined {
  const match = SEMVER_PATTERN.exec(version)
  if (match === null) return undefined
  const core = [Number(match[1]), Number(match[2]), Number(match[3])] as const
  if (!core.every(Number.isSafeInteger)) return undefined
  const prerelease = match[4] === undefined
    ? []
    : match[4].split('.').map(identifier => /^\d+$/.test(identifier) ? Number(identifier) : identifier)
  return { core, prerelease }
}

/** Compare one prerelease identifier: numeric identifiers compare numerically and sort below alphanumeric ones. */
function compareIdentifiers(left: string | number, right: string | number): number {
  if (typeof left === 'number' && typeof right === 'number') return Math.sign(left - right)
  if (typeof left === 'number') return -1
  if (typeof right === 'number') return 1
  return left < right ? -1 : left > right ? 1 : 0
}

/** Compare two parsed versions the way semver precedence requires; a release outranks its prereleases. */
function compareSemver(left: Semver, right: Semver): number {
  for (let index = 0; index < 3; index += 1) {
    const difference = left.core[index]! - right.core[index]!
    if (difference !== 0) return Math.sign(difference)
  }
  if (left.prerelease.length === 0 || right.prerelease.length === 0) {
    return left.prerelease.length === right.prerelease.length ? 0 : left.prerelease.length === 0 ? 1 : -1
  }
  const shared = Math.min(left.prerelease.length, right.prerelease.length)
  for (let index = 0; index < shared; index += 1) {
    const difference = compareIdentifiers(left.prerelease[index]!, right.prerelease[index]!)
    if (difference !== 0) return difference
  }
  return Math.sign(left.prerelease.length - right.prerelease.length)
}

/**
 * Decide whether a resolved host package version is inside the supported `>=0.2.2-rc.3 <0.3.0-0` range.
 * @param version - A package version string, for example `0.2.2-rc.5`.
 * @returns `true` only for a valid semver inside the range.
 */
export function isSupportedDshHostVersion(version: string): boolean {
  const minimum = parseSemver(MIN_DSH_SUBAGENT_VERSION)
  const maximum = parseSemver(MAX_DSH_SUBAGENT_VERSION_EXCLUSIVE)
  const candidate = parseSemver(version)
  if (candidate === undefined || minimum === undefined || maximum === undefined) return false
  return compareSemver(candidate, minimum) >= 0 && compareSemver(candidate, maximum) < 0
}

/** The minimum live service shape checked before any writing storage or child is opened. */
export interface HostSubagentService { start?: unknown; startActivation?: unknown }

/**
 * Reject a host whose resolved subagent package is outside the supported range, or whose live service is not that contract.
 * @param subagentVersion - Version string from {@link resolvedSubagentPackageVersion}.
 * @param subagents - The loaded service, when the host mounted one.
 * @param agents - The loaded agent registry, required before a local child can be captured.
 */
export function assertVerifiedDshHost(subagentVersion: string, subagents: HostSubagentService | undefined, agents: unknown): void {
  const resolved = subagentVersion === '' ? 'unresolved' : JSON.stringify(subagentVersion)
  if (!isSupportedDshHostVersion(subagentVersion)) {
    throw new Error(`dsh-story-weaver requires the resolved @deepseek-ai/dsh-subagent package version to satisfy >=${MIN_DSH_SUBAGENT_VERSION} <${MAX_DSH_SUBAGENT_VERSION_EXCLUSIVE}. Resolved ${resolved}. Tested baselines: ${VERIFIED_DSH_SUBAGENT_VERSIONS.join(', ')}. The package.json export identifies that module only; it is not a DSH application version, and startActivation existing does not identify a release.`)
  }
  if (subagents === undefined || typeof subagents.startActivation !== 'function' || typeof subagents.start === 'function') {
    throw new Error(`The loaded subagents service does not match the verified ${subagentVersion} contract: startActivation must be a function and start must be absent. This shape check does not identify any other DSH release.`)
  }
  if (agents === undefined) throw new Error(`dsh-story-weaver requires the host agents service on DSH ${subagentVersion} before writing storage opens.`)
}
