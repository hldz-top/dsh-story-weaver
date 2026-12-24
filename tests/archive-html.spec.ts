/** The archive page is offline, escaped, and still readable when a stage is missing. */
import { expect, it } from 'vitest'
import { archiveFilename, renderNovelArchiveHtml } from '../src/archive-html.ts'
import { assembleNovelArchive } from '../src/archive-model.ts'
import { archiveRelationshipFixture } from './support/archive-relationship-fixture.ts'

it('cleans a download name and falls back when the title cannot be a filename', () => {
  expect(archiveFilename('青囊赘婿')).toBe('青囊赘婿-生成档案.html')
  expect(archiveFilename('a/b:c*?.html')).toBe('abc.html-生成档案.html')
  expect(archiveFilename('   ')).toBe('novel-archive.html')
  expect(archiveFilename('../etc')).toBe('etc-生成档案.html')
})

it('escapes markup and script breakouts, and still renders an empty novel', () => {
  const hostile = assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '</script><script>alert(1)</script>',
    briefText: '<img src=x onerror=alert(1)>',
    settings: [{ code: 'a1', markdown: '**安全**\n\n<script>alert(1)</script>', facts: [{ id: 'f', statement: `a<b>'"` }] }],
    relationships: { nodes: [{ id: 'a"b', name: '陆知微', role: '主角', state: '</script>', hero: true }, { id: 'c', name: '沈砚舟', role: '赘婿', state: '隐忍' }], edges: [{ a: 'a"b', b: 'c', type: '试探', state: '互相观察' }] },
  })
  const html = renderNovelArchiveHtml(hostile)
  expect(html).not.toContain('<script>alert')
  expect(html).not.toMatch(/<img\b/u)
  expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  expect(html).not.toContain('fonts.googleapis.com')
  expect(html).toContain('<style>')
  expect(html).toContain('<svg')
  expect(html).toContain('data-palette="qing"')
  expect(html).toContain('data-palette="slate"')
  expect(html).toContain('沉浸阅读')
  expect(html).toContain('id="search"')
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  expect(html).toContain('\\u003c/script\\u003e')
  expect(html.split('<script').length).toBeGreaterThan(2)
})

it('draws chapter prose, an obligation filter and a word chart from a partial outline', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '雾港',
    bookOutline: { revision: 1, chapters: [{ chapterNumber: 1, title: '夜航', purpose: '发现日志', obligations: [{ id: 'log', description: '找到日志' }] }] },
    chapterOutlines: [{ chapterNumber: 1, title: '夜航', purpose: '发现日志', hook: '灯还亮着', scenes: [{ id: 's1', purpose: '登船', action: '推门' }] }],
    chapters: [{ chapterNumber: 1, title: '夜航', wordCount: 3200, minChapterWords: 3000, maxChapterWords: 5000, timeline: ['入夜'], plants: [{ id: 'p', text: '旧伤', kind: 'plant' }], scenes: [{ id: 's1', paragraphs: ['林澜推开舱门。', '【甲板】', '雾还没有散。'] }], repairCount: 1 }],
  }))
  expect(html).toContain('data-filter="open"')
  expect(html).toContain('对照本章章纲')
  expect(html).toContain('曾返修 1 次')
  expect(html).toContain('class="chart"')
  expect(html).toContain('林澜推开舱门。')
  expect(html).toContain('.reader-prose .prose{font-size:inherit;line-height:inherit')
  expect(html).toContain('color-scheme:dark')
  expect(html).toContain('aria-expanded')
  expect(html).toContain('跳转到完整章纲卡片')
  expect(html).not.toContain('card.scrollIntoView')
  expect(html).toContain("closest('svg,script,style,mark,input,button,textarea,select')")
  expect(html).toContain('搜索设定、伏笔、章纲')
})

it('bows a non-hero chord away from the center card and keeps radial edges straight', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '青囊赘婿',
    relationships: {
      nodes: [
        { id: 'shen', name: '沈砚舟', role: '主角', state: '隐忍', hero: true },
        { id: 'lu', name: '陆知微', role: '妻子', state: '试探' },
        { id: 'zhou', name: '周妈', role: '老佣', state: '松口' },
      ],
      edges: [
        { a: 'shen', b: 'lu', type: '名义夫妻', state: '试探' },
        { a: 'lu', b: 'zhou', type: '主仆', state: '忠诚' },
      ],
    },
  }))
  expect(html).toContain('<path class="edge"')
  expect(html).toContain(' Q ')
  expect(html).toContain('<line class="edge"')
  expect(html).toContain('.rel.dim .person:not(.on) .nname')
  expect(html).not.toContain('.rel.dim .person:not(.on){opacity')
})

it('draws real-shaped relationship edges and concrete identity labels', () => {
  const model = assembleNovelArchive(archiveRelationshipFixture())
  expect(model.relationships.edges.length).toBeGreaterThan(0)
  const html = renderNovelArchiveHtml(model)
  expect(html).toMatch(/<(?:line|path) class="edge"/u)
  expect(html).toMatch(/class="nrole[^"]*"[^>]*>掌门</u)
  expect(html).toMatch(/class="nrole[^"]*"[^>]*>执法长老</u)
  expect(html).toMatch(/class="nrole[^"]*"[^>]*>首席弟子</u)
  expect(html).toMatch(/class="nrole[^"]*"[^>]*>丹堂长老</u)
  expect(html).toMatch(/class="nrole[^"]*"[^>]*>青石镇杂货商</u)
})

it('keeps the inline archive script syntactically valid', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '雾港' }))
  const withoutJson = html.replace(/<script type="application\/json"[\s\S]*?<\/script>/u, '')
  const script = /<script>([\s\S]*?)<\/script>/u.exec(withoutJson)?.[1] ?? ''
  expect(script.length).toBeGreaterThan(100)
  expect(() => new Function(script)).not.toThrow()
})

it('keeps relationship labels off the person cards and away from each other', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '青囊赘婿',
    relationships: {
      nodes: [
        { id: 'shen', name: '沈砚舟', role: '主角', state: '隐忍', hero: true },
        { id: 'lu', name: '陆知微', role: '名义妻子', state: '试探' },
        { id: 'shan', name: '陆景山', role: '岳父', state: '认出针法' },
        { id: 'zhou', name: '周妈', role: '老佣', state: '松口' },
        { id: 'ying', name: '影主', role: '幕后', state: '未露面' },
        { id: 'yuan', name: '陆知远', role: '长兄', state: '围堵' },
      ],
      edges: [
        { a: 'shen', b: 'lu', type: '名义夫妻', state: '试探' },
        { a: 'shan', b: 'lu', type: '父女', state: '施压' },
        { a: 'shan', b: 'shen', type: '翁婿', state: '暗查' },
        { a: 'zhou', b: 'lu', type: '主仆', state: '忠诚' },
        { a: 'zhou', b: 'shen', type: '信息源', state: '松口' },
        { a: 'ying', b: 'shan', type: '操纵', state: '白手套' },
        { a: 'yuan', b: 'lu', type: '兄妹', state: '围堵' },
      ],
    },
  }))
  const labels = [...html.matchAll(/<text class="elabel"[^>]* x="(-?\d+)" y="(-?\d+)"/gu)].map(match => ({ x: Number(match[1]), y: Number(match[2]) }))
  const boxes = [...html.matchAll(/<rect class="nbox[^"]*" x="(-?\d+)" y="(-?\d+)" width="148" height="60"/gu)].map(match => ({ x: Number(match[1]), y: Number(match[2]) }))
  expect(labels.length).toBe(7)
  expect(boxes.length).toBe(6)
  for (const label of labels) {
    expect(boxes.some(box => label.x >= box.x && label.x <= box.x + 148 && label.y >= box.y && label.y <= box.y + 60)).toBe(false)
  }
  for (let left = 0; left < labels.length; left += 1) {
    for (let right = left + 1; right < labels.length; right += 1) {
      const dx = Math.abs((labels[left]?.x ?? 0) - (labels[right]?.x ?? 0))
      const dy = Math.abs((labels[left]?.y ?? 0) - (labels[right]?.y ?? 0))
      expect(dx < 44 && dy < 20).toBe(false)
    }
  }
})

it('never prints a stored 36-character identity in the reading archive', () => {
  const legacyNovelId = 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc'
  const html = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: legacyNovelId,
    title: '雾港',
    chapters: [{ chapterNumber: 1, title: '夜航', wordCount: 3200, minChapterWords: 3000, maxChapterWords: 5000,
      scenes: [{ id: 's1', paragraphs: ['林澜推开舱门。'] }] }],
  }))
  expect(html).not.toContain(legacyNovelId)
  expect(html).not.toMatch(/13941dc3-e4ab/u)
})

it('defaults to the deepseek whale-blue palette with offline inline SVG animations and branding', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '青囊赘婿',
    briefText: '神医赘婿在都市行医。',
  }))
  expect(html).toContain('<html lang="zh-CN" data-palette="deepseek" data-genre-theme="qing">')
  expect(html).toContain('data-palette="deepseek" aria-pressed="true"')
  expect(html).toContain('鲸蓝深潜（默认）')
  expect(html).toContain('rel="icon" type="image/svg+xml" href="data:image/svg+xml,')
  expect(html).toContain('DeepSeek Harness · Story Weaver')
  expect(html).toContain('class="ds-backdrop"')
  expect(html).toContain('id="ds-whale-stage"')
  expect(html).toContain('id="ds-shader"')
  expect(html).toContain('id="meridian-fill"')
  expect(html).toContain('class="hero-ctas"')
  expect(html).toContain('class="ds-mascot-gif" href="data:image/gif;base64,')
  expect(html).toContain('@keyframes ds-whale-float')
  expect(html).toContain('@keyframes ds-edge-flow')
  expect(html).not.toMatch(/<img\b/u)
  expect(html).not.toContain('fonts.googleapis.com')
})

it('styles the empty-reader back button as a pill and scrolls every in-page anchor smoothly', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '雾港' }))
  expect(html).toContain('<button type="button" class="cta-primary" id="empty-back">返回档案模式</button>')
  expect(html).toContain('#empty-back{margin-top:16px}')
  expect(html).toMatch(/\.cta-primary[^{}]*\{[^}]*border-radius:999px/u)
  expect(html).toContain('.stage{position:relative;padding-bottom:56px}')
  expect(html).toContain('#settings,#outline,#chapter-outlines,#bodies,#rel-panel,.stage,.chapter,[id^="outline-"]{scroll-margin-top:calc(var(--toolbar-h,58px) + 20px)}')
  expect(html).not.toContain('scroll-margin-top:84px')
  expect(html).not.toContain('scroll-margin-top:76px')
  const withoutJson = html.replace(/<script type="application\/json"[\s\S]*?<\/script>/u, '')
  const script = /<script>([\s\S]*?)<\/script>/u.exec(withoutJson)?.[1] ?? ''
  expect(script).toContain('a[href^="#"]')
  expect(script).toContain('scrollIntoView')
  expect(script).toContain("history.replaceState(null, '', '#' + id)")
  expect(() => new Function(script)).not.toThrow()
})

it('hides the synthetic batch placeholder fact while keeping real setting facts', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '雾港',
    settings: [
      { code: 'g2', markdown: '主线围绕追查账本展开。', facts: [{ id: 'batch-g2', statement: '重复的首行' }, { id: 'main-line', statement: '真正的设定事实' }] },
      { code: 'g3', markdown: '阶段目标尚未定稿。', facts: [{ id: 'batch-g3', statement: '另一个重复首行' }] },
    ],
  }))
  expect(html).toContain('真正的设定事实')
  expect(html).not.toContain('batch-g2')
  expect(html).not.toContain('batch-g3')
  expect(html).toContain('<ul class="facts"><li><code>main-line</code>真正的设定事实</li></ul>')
  expect(html.match(/<ul class="facts">/gu)?.length).toBe(1)
})

it('anchors the reading progress bar to the bottom edge of the toolbar', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '雾港' }))
  const toolbarBlock = /<header class="toolbar">([\s\S]*?)<\/header>/u.exec(html)?.[1] ?? ''
  expect(toolbarBlock).toContain('<div class="progress" id="progress" hidden><span id="progress-bar"></span></div>')
  expect(toolbarBlock.indexOf('class="progress"')).toBeGreaterThan(toolbarBlock.indexOf('class="tools"'))
  expect(html.match(/id="progress"/gu)?.length).toBe(1)
  expect(html.match(/id="progress-bar"/gu)?.length).toBe(1)
  expect(html).toContain('.progress{position:absolute;left:0;right:0;bottom:0;height:3px;pointer-events:none;background:transparent}')
  expect(html).toContain('html[data-mode="read"] .progress{display:block}')
  expect(html).not.toContain('top:53px')
  expect(html).not.toContain('.progress{position:fixed')
})

it('syncs the wrapped toolbar height into --toolbar-h so offsets never clip content', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '雾港' }))
  const withoutJson = html.replace(/<script type="application\/json"[\s\S]*?<\/script>/u, '')
  const script = /<script>([\s\S]*?)<\/script>/u.exec(withoutJson)?.[1] ?? ''
  expect(script).toContain("document.querySelector('.toolbar')")
  expect(script).toContain('getBoundingClientRect().height')
  expect(script).toContain("root.style.setProperty('--toolbar-h', Math.ceil(height) + 'px')")
  expect(script).toContain('syncToolbarOffset()')
  expect(script).toContain("window.addEventListener('resize', syncToolbarOffset")
  expect(script).toContain('new ResizeObserver(syncToolbarOffset)')
  expect(html).toContain('padding-top:calc(var(--toolbar-h,58px) + 12px)')
  expect(html).toContain('@media (max-width:720px){:root{--toolbar-h:144px}')
  expect(html).not.toContain('padding-top:136px')
  expect(() => new Function(script)).not.toThrow()
})

it('renders a v25 pitch card with escaped hooks and omits the card when a historical outline has none', () => {
  const pitch = {
    titleOptions: ['雾港夜航', '<script>alert(1)</script>'],
    oneLineHook: '她推开舱门，<img src=x onerror=alert(1)>灯还亮着。',
    cheatExamples: ['金手指：一枚会撒谎的罗盘'],
    coreRelationLock: '林澜必须与仇人共用同一盏灯',
    mustSeeScenes: ['甲板对峙', '"><script>alert(1)</script>'],
    storyGenes: {
      emotionTags: ['不甘', '<b>怒</b>'],
      keywordPool: ['航标', '雾'],
      ultimateHook: '航标指向的是她自己的名字',
    },
    openingOptions: [
      { style: '强冲突版', preview: '刀已经架在脖子上。' },
      { style: '强反差版', preview: '葬礼上有人鼓掌。' },
      { style: '强情绪版"><script>', preview: '她没有哭，<script>alert(1)</script>' },
    ],
  }
  const html = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '雾港',
    bookOutline: { revision: 2, contentMarkdown: '林澜在雾港找回被偷走的航标。', pitch },
  }))
  const pitchAt = html.indexOf('id="pitch-card"')
  const synopsisAt = html.indexOf('<div class="label">主线</div>')
  expect(pitchAt).toBeGreaterThan(0)
  expect(synopsisAt).toBeGreaterThan(pitchAt)
  expect(html).toContain('data-pitch="true"')
  expect(html).toContain('卖点与钩子 · 市场卡')
  expect(html).toContain('候选书名')
  expect(html).toContain('雾港夜航')
  expect(html).toContain('class="pitch-hook"')
  expect(html).toContain('作品基因')
  expect(html).toContain('data-pitch-emotions="true"')
  expect(html).toContain('data-pitch-keywords="true"')
  expect(html).toContain('终极钩子')
  expect(html).toContain('航标指向的是她自己的名字')
  expect(html).toContain('核心关系互锁')
  expect(html).toContain('林澜必须与仇人共用同一盏灯')
  expect(html).toContain('data-pitch-cheats="true"')
  expect(html).toContain('金手指玩法画面')
  expect(html).toContain('data-pitch-scenes="true"')
  expect(html).toContain('必看名场面')
  expect(html).toContain('黄金开篇候选（三选一）')
  expect(html).toContain('class="pitch-openings"')
  expect(html).toContain('data-opening-style="强冲突版"')
  expect(html).toContain('data-opening-style="强反差版"')
  expect(html).toContain('data-opening-style="强情绪版&quot;&gt;&lt;script&gt;"')
  expect(html).toContain('刀已经架在脖子上。')
  expect(html).toContain('.pitch-panel{display:grid;gap:14px;position:relative;overflow:hidden;scroll-margin-top:calc(var(--toolbar-h,58px) + 16px)}')
  expect(html).toContain('.pitch-openings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))')
  expect(html).toContain('.pitch-openings{grid-template-columns:1fr}')
  expect(html).toContain('var(--accent)')
  expect(html).toContain('var(--ink)')
  expect(html).toContain('var(--surface)')
  expect(html).not.toContain('<script>alert')
  expect(html).not.toMatch(/<img\b/u)
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  expect(html).toContain('&lt;b&gt;怒&lt;/b&gt;')

  const historical = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '雾港',
    bookOutline: { revision: 1, contentMarkdown: '林澜在雾港找回被偷走的航标。', chapters: [{ chapterNumber: 1, title: '夜航', purpose: '发现日志' }] },
  }))
  expect(historical).not.toContain('id="pitch-card"')
  expect(historical).not.toContain('data-pitch="true"')
  expect(historical).not.toContain('卖点与钩子 · 市场卡')
  expect(historical).toContain('<div class="label">主线</div>')

  const hookOnly = renderNovelArchiveHtml(assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '雾港',
    bookOutline: { revision: 1, pitch: { oneLineHook: '只留一句钩子。', titleOptions: ['  '], openingOptions: [{ style: '强冲突版', preview: '  ' }] } },
  }))
  expect(hookOnly).toContain('id="pitch-card"')
  expect(hookOnly).toContain('只留一句钩子。')
  expect(hookOnly).not.toContain('候选书名')
  expect(hookOnly).not.toContain('黄金开篇候选')
  expect(hookOnly).not.toContain('class="pitch-openings"')
})

it('reserves bottom clearance so the floating back-to-top button never covers the pager or footer', () => {
  const html = renderNovelArchiveHtml(assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '雾港' }))
  expect(html).toMatch(/\.pager\{[^}]*padding-bottom:64px/u)
  expect(html).toContain('.wrap{max-width:1120px;margin:0 auto;padding-bottom:76px}')
  expect(html).toContain('.reader-tools{display:flex;flex-wrap:wrap;gap:6px')
  expect(html).toContain('.ds-top-btn{height:32px;padding:0 10px;font-size:12px;right:12px;bottom:12px}')
  const pagerPad = Number(/\.pager\{[^}]*padding-bottom:(\d+)px/u.exec(html)?.[1] ?? '0')
  const wrapPad = Number(/\.wrap\{[^}]*padding-bottom:(\d+)px/u.exec(html)?.[1] ?? '0')
  const bodyPad = Number(/body\{[^}]*padding:0 16px (\d+)px/u.exec(html)?.[1] ?? '0')
  // The floating button occupies the bottom 12px offset plus its 32px height, so every page-ending element reserves more than that.
  expect(pagerPad + bodyPad).toBeGreaterThanOrEqual(44)
  expect(wrapPad + bodyPad).toBeGreaterThanOrEqual(44)
  const pager = /<div class="pager">([\s\S]*?)<\/div>/u.exec(html)?.[1] ?? ''
  expect(pager).toContain('id="prev-chapter"')
  expect(pager).toContain('id="next-chapter"')
})
