/** Host package version range and live service shape, checked before storage or a child starts. */
import { Context } from '@deepseek-ai/cordis'
import { expect, it, onTestFinished } from 'vitest'
import {
  assertVerifiedDshHost, isSupportedDshHostVersion, MIN_DSH_SUBAGENT_VERSION, resolvedSubagentPackageVersion,
  VERIFIED_DSH_SUBAGENT_VERSION, VERIFIED_DSH_SUBAGENT_VERSIONS,
} from '../src/host-contract.ts'
import * as Story from '../src/index.ts'

const verifiedService = { startActivation() { return Promise.reject(new Error('must not start')) } }

/** Every version inside `>=0.3.0-rc.2 <0.4.0-0`, including later 0.3.x prereleases and releases. */
const SUPPORTED_VERSIONS = ['0.3.0-rc.2', '0.3.0-rc.3', '0.3.0', '0.3.1', '0.3.9'] as const

/** Below the minimum, at or above the next family, or not a semver string at all. */
const UNSUPPORTED_VERSIONS = ['0.2.2-rc.3', '0.2.3', '0.3.0-rc.1', '0.3.0-alpha.1', '0.4.0-0', '0.4.0', '', 'not-a-version'] as const

it('reads the official subagent package version and keeps the tested baselines', () => {
  expect(resolvedSubagentPackageVersion()).toBe(VERIFIED_DSH_SUBAGENT_VERSION)
  expect(VERIFIED_DSH_SUBAGENT_VERSION).toBe('0.3.0-rc.2')
  expect(MIN_DSH_SUBAGENT_VERSION).toBe('0.3.0-rc.2')
  expect(VERIFIED_DSH_SUBAGENT_VERSIONS).toEqual(['0.3.0-rc.2'])
})

it.each([...SUPPORTED_VERSIONS])('accepts the semver-compatible host version %s', version => {
  expect(isSupportedDshHostVersion(version)).toBe(true)
  expect(() => assertVerifiedDshHost(version, verifiedService, {})).not.toThrow()
})

it.each([...UNSUPPORTED_VERSIONS])('rejects the host version %j outside >=0.3.0-rc.2 <0.4.0-0', version => {
  expect(isSupportedDshHostVersion(version)).toBe(false)
  expect(() => assertVerifiedDshHost(version, verifiedService, {})).toThrow(/>=0\.3\.0-rc\.2 <0\.4\.0-0/)
})

it('keeps unresolved, the tested baseline and the package.json export in the rejection message', () => {
  expect(() => assertVerifiedDshHost('', verifiedService, {})).toThrow(/unresolved/)
  expect(() => assertVerifiedDshHost('0.2.3', verifiedService, {})).toThrow(/0\.3\.0-rc\.2/)
  expect(() => assertVerifiedDshHost('0.4.0', verifiedService, {})).toThrow(/package\.json export/)
})

it('orders prereleases numerically rather than lexicographically', () => {
  expect(isSupportedDshHostVersion('0.3.0-rc.10')).toBe(true)
  expect(isSupportedDshHostVersion('0.3.10')).toBe(true)
  expect(isSupportedDshHostVersion('0.4.0-0')).toBe(false)
  expect(isSupportedDshHostVersion('0.3.0-rc.2+build.7')).toBe(true)
})

it('keeps the live service contract: startActivation present, start absent, agents mounted', () => {
  expect(() => assertVerifiedDshHost('0.3.0', { start() { return undefined }, startActivation() { return undefined } }, {})).toThrow(/start must be absent/)
  expect(() => assertVerifiedDshHost('0.3.0', { startActivation: 'present' }, {})).toThrow(/startActivation must be a function/)
  expect(() => assertVerifiedDshHost('0.3.0', undefined, {})).toThrow(/startActivation must be a function/)
  expect(() => assertVerifiedDshHost('0.3.0', verifiedService, undefined)).toThrow(/agents service/)
  expect(() => assertVerifiedDshHost(VERIFIED_DSH_SUBAGENT_VERSION, verifiedService, {})).not.toThrow()
  expect(() => assertVerifiedDshHost('0.3.1', verifiedService, {})).not.toThrow()
})

it('rejects a valid writing config before opening storage when the host service is absent', async () => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  await expect(Story.apply(ctx, new Story.Config())).rejects.toThrow(/startActivation must be a function/)
  expect(ctx.get('story')).toBeUndefined()
  expect(ctx.get('storyRunner')).toBeUndefined()
})
