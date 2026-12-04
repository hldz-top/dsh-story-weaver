/** Publish metadata for the public npm release: real repository links, engine ranges and dependency placement. */
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'

const DSH_RANGE = '>=0.2.2-rc.3 <0.3.0-0'
const REPOSITORY = 'https://github.com/hldz-top/dsh_story_weaver'

interface Manifest {
  readonly version: string
  readonly homepage: string
  readonly bugs: { readonly url: string }
  readonly repository: { readonly type: string; readonly url: string }
  readonly engines: Readonly<Record<string, string>>
  readonly publishConfig: { readonly access: string; readonly registry: string }
  readonly keywords: readonly string[]
  readonly dependencies: Readonly<Record<string, string>>
  readonly peerDependencies: Readonly<Record<string, string>>
  readonly peerDependenciesMeta: Readonly<Record<string, { readonly optional?: boolean }>>
  readonly devDependencies: Readonly<Record<string, string>>
}

async function manifest(): Promise<Manifest> {
  return JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as Manifest
}

it('keeps 0.8.1 on the public npm registry with the real GitHub links and engine ranges', async () => {
  const pkg = await manifest()
  expect(pkg.version).toBe('0.8.1')
  expect(pkg.publishConfig).toEqual({ access: 'public', registry: 'https://registry.npmjs.org/' })
  expect(pkg.homepage).toBe(`${REPOSITORY}#readme`)
  expect(pkg.bugs.url).toBe(`${REPOSITORY}/issues`)
  expect(pkg.repository).toEqual({ type: 'git', url: `git+${REPOSITORY}.git` })
  expect(pkg.engines.node).toBe('^22.19.0 || >=24')
  expect(pkg.engines.dsh).toBe(DSH_RANGE)
})

it('declares the host brand as one optional peer, never as a pinned dependency', async () => {
  const pkg = await manifest()
  expect(pkg.dependencies).toEqual({ '@deepseek-ai/schemastery': '^3.19.0', zod: '^4.6.6' })
  expect(pkg.peerDependencies['@deepseek-ai/cordis']).toBe('^4.1.0')
  expect(pkg.peerDependencies['@deepseek-ai/dsh-brand']).toBe(DSH_RANGE)
  expect(pkg.peerDependenciesMeta['@deepseek-ai/dsh-brand']).toEqual({ optional: true })
  expect(pkg.devDependencies['@deepseek-ai/dsh-brand']).toBe('0.2.2-rc.3')
  for (const [name, range] of Object.entries(pkg.peerDependencies)) {
    if (name.startsWith('@deepseek-ai/dsh-')) expect(range, name).toBe(DSH_RANGE)
    expect(pkg.peerDependenciesMeta[name]?.optional, name).toBe(true)
  }
})

it('keeps the existing community search keywords and adds the story bundle hints', async () => {
  const pkg = await manifest()
  expect(pkg.keywords).toEqual(expect.arrayContaining(['dsh', 'dsh-plugin', 'deepseek', 'deepseek-harness', 'novel', 'writing', 'story', 'dsh-bundle']))
})
