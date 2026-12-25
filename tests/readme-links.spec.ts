/** The published README is the concise Chinese package page: frontmatter, shipped links, relative preview images and the common tool names. */
import { readFile, stat } from 'node:fs/promises'
import { expect, it } from 'vitest'

const LICENSE_LINK = 'third_party/lieflat-less-ai-tone.LICENSE'
const UPSTREAM_LINK = 'https://github.com/larashero3-dotcom/lieflat-less-ai-tone'
// The GitHub Pages sample is a plain static file: it is linked from the README, never shipped in the npm tarball.
const DEMO_LINK = 'https://hldz-top.github.io/dsh-story-weaver/demo/strongest-elder.html'
const DEMO_SAMPLE = 'docs/demo/strongest-elder.html'
const SCREENSHOT_DIR = 'assets/screenshots'
const SCREENSHOTS = [
  '01-banner.png',
  '02-settings.png',
  '03-archive-graph.png',
  '04-archive-hero.png',
  '05-run-progress.png',
  '06-archive-reader.png',
  '07-archive-outline.png',
  '08-archive-light.png',
  '09-brainstorm.jpg',
  '10-checkpoint-resume.jpg',
] as const
const SCREENSHOT_LINKS = SCREENSHOTS.map(file => `${SCREENSHOT_DIR}/${file}`)
const ICON_PATH = 'assets/icon-256.png'
const MAX_ICON_BYTES = 256 * 1024
const TOOLS = [
  'story_write', 'story_revise', 'story_update', 'story_resume', 'story_stop',
  'story_get_settings', 'story_get_manuscript', 'story_read_artifact', 'story_preview', 'story_settings_import',
] as const
const HEADINGS = ['# DSH Story Weaver', '## 核心功能', '## 安装与卸载', '## 常用工具', '## 本地开发', '## 致谢与开源许可'] as const

interface Manifest {
  readonly files: readonly string[]
  readonly icon?: string | undefined
}

async function readManifest(): Promise<Manifest> {
  return JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as Manifest
}

it('README frontmatter, shipped links, preview images and common tool names match the concise package page', async () => {
  const [readme, manifest] = await Promise.all([
    readFile(new URL('../README.md', import.meta.url), 'utf8'),
    readManifest(),
  ])
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(readme)
  expect(frontmatter).not.toBeNull()
  const fields = Object.fromEntries(frontmatter![1]!.split('\n').map(line => {
    const parsed = /^([A-Za-z]+): "([^"]*)"$/.exec(line)
    expect(parsed, line).not.toBeNull()
    return [parsed![1]!, parsed![2]!]
  }))
  expect(fields).toEqual({
    description: '基于 DSH 的独立长篇小说创作、去 AI 味评审与持久化写作插件。',
    kind: 'package-bundle',
  })
  let cursor = -1
  for (const heading of HEADINGS) {
    const at = readme.indexOf(heading)
    expect(at, heading).toBeGreaterThan(cursor)
    cursor = at
  }

  // GitHub-only shields badges stay raw HTML: horizontal side by side there, cleanly omitted by DSH `omitHtml`.
  expect([...readme.matchAll(/<img src="https:\/\/img\.shields\.io\/[^"]+" alt="[^"]*">/g)]).toHaveLength(4)

  const targets = [...readme.matchAll(/\]\(([^)\s]+)\)/g)].map(match => match[1]!)
  expect(targets.filter(target => /^(\.\/)?(docs|src|tests)\//.test(target))).toEqual([])
  expect(targets.filter(target => target.startsWith('https://github.com/hldz-top/dsh-story/blob/'))).toEqual([])
  expect(new Set(targets)).toEqual(new Set([LICENSE_LINK, UPSTREAM_LINK, DEMO_LINK, ...SCREENSHOT_LINKS]))

  // Every preview must be a standard relative Markdown image, because DSH resolves those through `/detail-file`
  // while raw HTML `<img>` is stripped by `omitHtml: true`.
  const imageTargets = [...readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map(match => match[1]!)
  expect(new Set(imageTargets)).toEqual(new Set(SCREENSHOT_LINKS))
  expect(readme).not.toMatch(/<img\b[^>]*assets\/screenshots\//i)
  expect(readme).not.toContain('raw.githubusercontent.com')

  expect(manifest.files).toEqual(expect.arrayContaining(['README.md', 'third_party', SCREENSHOT_DIR]))
  // The live demo is a GitHub Pages artifact under `docs/`, so it must never be swept into the npm tarball.
  expect(manifest.files).not.toContain('docs')
  expect(manifest.files.filter(entry => entry.startsWith('docs/'))).toEqual([])
  expect((await stat(new URL(`../${LICENSE_LINK}`, import.meta.url))).isFile()).toBe(true)
  const demo = await stat(new URL(`../${DEMO_SAMPLE}`, import.meta.url))
  expect(demo.isFile()).toBe(true)
  expect(demo.size).toBeGreaterThan(0)

  // The demo stays one plain blockquote link in the preview section; raw HTML anchors are stripped by DSH `omitHtml`.
  const previewSection = readme.slice(readme.indexOf('## 界面预览'), readme.indexOf('## 一键安装'))
  const demoLines = previewSection.split('\n').filter(line => line.includes(DEMO_LINK))
  expect(demoLines).toHaveLength(1)
  expect(demoLines[0]!.startsWith('> ')).toBe(true)
  expect(readme).not.toMatch(/<a\b[^>]*strongest-elder\.html/i)

  const toolsSection = readme.slice(readme.indexOf('## 常用工具'), readme.indexOf('## 本地开发'))
  expect([...toolsSection.matchAll(/`([a-z0-9_]+)`/g)].map(match => match[1]!)).toEqual([...TOOLS])
})

it('ships every preview screenshot and a package icon inside the npm tarball budget', async () => {
  const manifest = await readManifest()
  for (const link of SCREENSHOT_LINKS) {
    expect((await stat(new URL(`../${link}`, import.meta.url))).isFile(), link).toBe(true)
  }

  expect(manifest.files).toEqual(expect.arrayContaining([SCREENSHOT_DIR, ICON_PATH]))
  expect(manifest.icon).toBe(`./${ICON_PATH}`)
  const icon = await stat(new URL(`../${ICON_PATH}`, import.meta.url))
  expect(icon.isFile()).toBe(true)
  expect(icon.size).toBeGreaterThan(0)
  expect(icon.size).toBeLessThanOrEqual(MAX_ICON_BYTES)
})
