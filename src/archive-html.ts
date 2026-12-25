/** Self-contained HTML archive. No network, no third-party runtime, no unsanitized injection. */
import type {
  ArchiveBookOutlinePitch, ArchiveChapter, ArchiveChapterOutline, ArchiveObligation, ArchiveOpeningOption, ArchivePart, ArchivePerson, ArchiveSetting, ArchiveStoryGenes, ArchiveTheme, NovelArchiveModel,
} from './archive-model.ts'
import type { NovelDiagnosticsReport, PacingGrade } from './platform-diagnostics.ts'
import { WHALECHAN_GIF_DATA_URI } from './archive-mascot.ts'

interface Palette {
  readonly ground: string; readonly surface: string; readonly surface2: string
  readonly ink: string; readonly ink2: string; readonly ink3: string; readonly line: string
  readonly accent: string; readonly accentSoft: string; readonly accentInk: string
  readonly metal: string; readonly metalSoft: string; readonly onAccent: string; readonly shadow: string
}

const palettes: Record<ArchiveTheme, { readonly light: Palette; readonly dark: Palette }> = {
  deepseek: {
    light: { ground: '#EDF2FB', surface: '#F9FBFF', surface2: '#E4ECFA', ink: '#0F1B33', ink2: '#46597A', ink3: '#7285A8', line: '#C8D6F0', accent: '#4D6BFE', accentSoft: '#DCE6FF', accentInk: '#1D35A8', metal: '#0284C7', metalSoft: '#D7F0FD', onAccent: '#FFFFFF', shadow: '0 14px 36px rgba(34,64,148,.14)' },
    dark: { ground: '#070D1B', surface: '#0E172B', surface2: '#15223E', ink: '#E8F0FF', ink2: '#9EB3D8', ink3: '#6E85AE', line: '#22355B', accent: '#5D7BFF', accentSoft: '#192B5A', accentInk: '#C8D8FF', metal: '#38BDF8', metalSoft: '#0E2F47', onAccent: '#060C1A', shadow: '0 16px 42px rgba(0,0,0,.55)' },
  },
  qing: {
    light: { ground: '#EDF0EA', surface: '#F8F9F4', surface2: '#E3E9E2', ink: '#1B2629', ink2: '#52615D', ink3: '#7C8A86', line: '#C8D1C9', accent: '#1E6B63', accentSoft: '#D3E5DF', accentInk: '#12453F', metal: '#9A7434', metalSoft: '#EFE3CC', onAccent: '#FFFFFF', shadow: '0 10px 30px rgba(20,40,38,.14)' },
    dark: { ground: '#101817', surface: '#162120', surface2: '#1D2B29', ink: '#E1E9E4', ink2: '#A2B2AD', ink3: '#74847F', line: '#2D3D3A', accent: '#66B7AA', accentSoft: '#1C3532', accentInk: '#A9DDD3', metal: '#CFA766', metalSoft: '#382D1B', onAccent: '#0E1716', shadow: '0 10px 30px rgba(0,0,0,.45)' },
  },
  slate: {
    light: { ground: '#EEF1F4', surface: '#F7F9FB', surface2: '#E3E8EE', ink: '#1A242C', ink2: '#51606C', ink3: '#7A8792', line: '#C9D2DA', accent: '#275477', accentSoft: '#D5E3EE', accentInk: '#16364E', metal: '#A2733A', metalSoft: '#F0E4D2', onAccent: '#FFFFFF', shadow: '0 10px 30px rgba(20,32,44,.12)' },
    dark: { ground: '#10161C', surface: '#162029', surface2: '#1E2A35', ink: '#E4EAF0', ink2: '#A5B3C0', ink3: '#7D8C99', line: '#2E3C48', accent: '#7EB4D4', accentSoft: '#1B3142', accentInk: '#C5E0F2', metal: '#D4A15C', metalSoft: '#3A2E1C', onAccent: '#0E1419', shadow: '0 10px 30px rgba(0,0,0,.45)' },
  },
  vermilion: {
    light: { ground: '#F6F0EA', surface: '#FBF7F3', surface2: '#EFE4DA', ink: '#2A1E1C', ink2: '#6A534C', ink3: '#8E776F', line: '#E0D0C4', accent: '#9C3D35', accentSoft: '#F3DDD8', accentInk: '#6E241E', metal: '#9E7838', metalSoft: '#F3E6CC', onAccent: '#FFFFFF', shadow: '0 10px 30px rgba(60,24,18,.12)' },
    dark: { ground: '#1A1210', surface: '#241816', surface2: '#2E201C', ink: '#F3E8E2', ink2: '#C4A99F', ink3: '#8E746C', line: '#3E2C28', accent: '#E08A80', accentSoft: '#3A221E', accentInk: '#F6C7C1', metal: '#E0B56A', metalSoft: '#3A2C18', onAccent: '#1A100E', shadow: '0 10px 30px rgba(0,0,0,.48)' },
  },
  amber: {
    light: { ground: '#F6F1E8', surface: '#FBF8F2', surface2: '#EFE6D6', ink: '#2A2118', ink2: '#6A5744', ink3: '#8C7864', line: '#E0D2BC', accent: '#8F5A2B', accentSoft: '#F0E0CC', accentInk: '#5E3918', metal: '#2F635B', metalSoft: '#D5E7E2', onAccent: '#FFFFFF', shadow: '0 10px 30px rgba(48,28,12,.12)' },
    dark: { ground: '#16120C', surface: '#211B14', surface2: '#2B231A', ink: '#F4EBDF', ink2: '#C4B39A', ink3: '#8E7C66', line: '#3E3428', accent: '#E0A15A', accentSoft: '#3A2A18', accentInk: '#F6D7AE', metal: '#7EBEB2', metalSoft: '#1C3330', onAccent: '#1A120C', shadow: '0 10px 30px rgba(0,0,0,.48)' },
  },
}

const DEFAULT_ARCHIVE_PALETTE: ArchiveTheme = 'deepseek'
const paletteLabel: Record<ArchiveTheme, string> = { deepseek: '鲸蓝深潜', qing: '青碧宣纸', slate: '黛蓝素笺', vermilion: '朱砂古卷', amber: '琥珀羊皮' }
const groups: readonly { readonly prefix: string; readonly label: string }[] = [
  { prefix: 'a', label: '题材' }, { prefix: 'b', label: '世界' }, { prefix: 'c', label: '力量' }, { prefix: 'd', label: '势力' },
  { prefix: 'e', label: '人物' }, { prefix: 'f', label: '命名' }, { prefix: 'g', label: '情节' }, { prefix: 'h', label: '叙事' },
]
/** `settings-batch` stores one synthetic `batch-<code>` host fact for reviewer quoting; it is not reader content. */
const syntheticBatchFact = /^batch-[a-z][0-9]+$/u

/**
 * Safe download name for the living archive. Path separators and reserved characters are removed.
 * @param title - Novel title. Blank or illegal-only titles fall back to `novel-archive.html`.
 * @returns A single path segment ending in `-生成档案.html`.
 */
export function archiveFilename(title: string): string {
  const cleaned = [...title].filter(char => {
    const code = char.codePointAt(0) ?? 0
    return code > 31 && !'\\/:*?"<>|'.includes(char)
  }).join('')
    .replace(/\.\./gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/^\.+/u, '')
    .slice(0, 80)
    .trim()
  return cleaned.length === 0 ? 'novel-archive.html' : `${cleaned}-生成档案.html`
}

/**
 * Render one archive as a single offline HTML document.
 * @param model - Already assembled archive. Text is escaped; scripts never interpolate raw model strings.
 * @returns A complete HTML document.
 */
export function renderNovelArchiveHtml(model: NovelArchiveModel): string {
  const title = escapeHtml(model.title)
  return `<!doctype html>
<html lang="zh-CN" data-palette="${DEFAULT_ARCHIVE_PALETTE}" data-genre-theme="${model.genreTheme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" type="image/svg+xml" href="${deepseekFaviconUri()}">
<title>${title} · 生成档案 · DeepSeek Story Weaver</title>
<style>${documentCss()}</style>
</head>
<body>
${deepseekBackdropSvg()}
${toolbar(model)}
<div class="wrap" id="archive-root">
${header(model)}
<main class="meridian" id="meridian">
<span class="meridian-fill" id="meridian-fill" aria-hidden="true"></span>
${settingsSection(model)}
${outlineSection(model)}
${chapterOutlineSection(model)}
${bodySection(model)}
</main>
<footer class="ds-footer"><span class="ds-footer-brand">${deepseekWhaleSvg('ds-whale ds-whale-sm')}<strong>DeepSeek Harness · Story Weaver</strong></span><span class="ds-footer-meta">档案随已应用版本同步更新 · ${escapeHtml(model.modelLabel)} · ${escapeHtml(model.updatedAt)}</span></footer>
</div>
<button type="button" class="ds-top-btn" id="ds-top-btn" aria-label="返回顶部" hidden><span aria-hidden="true">↑</span><span>回到顶部</span></button>
${readerShell(model)}
<script type="application/json" id="rel-data">${relationshipJson(model)}</script>
<script>${clientScript()}</script>
</body>
</html>`
}

function deepseekFaviconUri(): string {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E3A8A"/><stop offset="100%" stop-color="#4D6BFE"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#bg)"/><path d="M18 37c0-11 9-18 20-18 9 0 15 6 15 13 0 8-7 13-17 13-7 0-12-2-15-5-3 3-8 3-10-1 3-1 5-2 6-5-3-2-5-6-2-9 3 2 4 5 5 8 1-3 2-5 4-6" fill="#EFF6FF"/><circle cx="43" cy="29" r="2.6" fill="#1E3A8A"/><circle cx="44" cy="28" r=".9" fill="#FFFFFF"/><path d="M40 12l1.4 3.2L44.6 16.6l-3.2 1.4L40 21.2l-1.4-3.2-3.2-1.4 3.2-1.4z" fill="#7DD3FC"/></svg>'
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function deepseekWhaleSvg(className: string): string {
  return `<svg class="${className}" viewBox="0 0 64 64" fill="none" aria-hidden="true"><path class="ds-w-body" d="M19 39C19 26.5 28 19 39.5 19C49 19 55 25 55 33C55 41.5 47.5 47 37 47C29.5 47 24 44.5 20.5 41.2C16.8 44.5 11.2 44.5 9 40.2C12.2 39.8 14.2 38.2 15.2 35.6C11.8 33.8 9.8 29.8 12.2 26.6C15.2 28.4 17.2 31.2 18.2 34.6" fill="currentColor"/><path class="ds-w-belly" d="M27.5 45.2C32 46.8 41.5 46.6 47.2 42.4C41.8 42.6 35.5 41.4 31.2 38.8C29.2 40.8 28 43 27.5 45.2Z" fill="#FFFFFF" fill-opacity=".35"/><circle cx="44.2" cy="30.2" r="2.5" fill="var(--surface)"/><circle cx="45" cy="29.4" r=".9" fill="currentColor"/><path class="ds-w-spark" d="M40 9.5L41.3 12.7L44.5 14L41.3 15.3L40 18.5L38.7 15.3L35.5 14L38.7 12.7Z" fill="var(--metal)"/></svg>`
}

function deepseekBackdropSvg(): string {
  return `<div class="ds-backdrop" aria-hidden="true"><canvas class="ds-shader" id="ds-shader"></canvas><svg class="ds-bg-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none">
  <defs>
    <radialGradient id="ds-glow-a" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/></radialGradient>
    <radialGradient id="ds-glow-b" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="var(--metal)" stop-opacity=".24"/><stop offset="100%" stop-color="var(--metal)" stop-opacity="0"/></radialGradient>
    <linearGradient id="ds-wave-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="var(--accent)" stop-opacity=".03"/><stop offset="50%" stop-color="var(--metal)" stop-opacity=".14"/><stop offset="100%" stop-color="var(--accent)" stop-opacity=".03"/></linearGradient>
    <linearGradient id="ds-thread-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--accent)" stop-opacity="0"/><stop offset="50%" stop-color="var(--metal)" stop-opacity=".45"/><stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/></linearGradient>
  </defs>
  <ellipse class="ds-aurora ds-aurora-1" cx="1180" cy="180" rx="460" ry="310" fill="url(#ds-glow-a)"/>
  <ellipse class="ds-aurora ds-aurora-2" cx="220" cy="760" rx="430" ry="290" fill="url(#ds-glow-b)"/>
  <path class="ds-thread ds-thread-1" d="M-80 210 C 260 90, 560 320, 960 150 S 1340 240, 1540 110" stroke="url(#ds-thread-g)" stroke-width="1.5"/>
  <path class="ds-thread ds-thread-2" d="M-60 640 C 310 530, 620 760, 1020 590 S 1360 660, 1520 520" stroke="url(#ds-thread-g)" stroke-width="1.2"/>
  <g class="ds-stars" fill="var(--metal)">
    <path class="ds-star ds-s1" d="M210 148l2.2 5.4 5.4 2.2-5.4 2.2-2.2 5.4-2.2-5.4-5.4-2.2 5.4-2.2z"/>
    <path class="ds-star ds-s2" d="M1260 280l2.6 6.2 6.2 2.6-6.2 2.6-2.6 6.2-2.6-6.2-6.2-2.6 6.2-2.6z"/>
    <path class="ds-star ds-s3" d="M840 120l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z"/>
    <path class="ds-star ds-s4" d="M1110 640l2 4.8 4.8 2-4.8 2-2 4.8-2-4.8-4.8-2 4.8-2z"/>
    <circle class="ds-star ds-s2" cx="420" cy="240" r="2.2"/>
    <circle class="ds-star ds-s1" cx="980" cy="390" r="2"/>
    <circle class="ds-star ds-s3" cx="1310" cy="540" r="2.4"/>
    <circle class="ds-star ds-s4" cx="150" cy="490" r="2"/>
  </g>
  <g class="ds-waves">
    <path class="ds-wave ds-wave-1" d="M-120 790 Q 180 730 480 790 T 1080 790 T 1680 790 L 1680 940 L -120 940 Z" fill="url(#ds-wave-g)"/>
    <path class="ds-wave ds-wave-2" d="M-160 830 Q 160 780 480 830 T 1120 830 T 1760 830 L 1760 940 L -160 940 Z" fill="url(#ds-wave-g)"/>
  </g>
</svg></div>`
}

function heroDeepseekScene(): string {
  return `<button type="button" class="ds-hero-scene" id="ds-whale-stage" aria-label="点击与 DeepSeek 小鲸娘互动，查看创作提示" title="点一点小鲸娘试试 ✨">
  <svg class="ds-stage-svg" viewBox="0 0 320 232" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="ds-orbit-grad" x1="25" y1="30" x2="295" y2="195" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="var(--metal)" stop-opacity=".12"/>
        <stop offset="50%" stop-color="var(--accent)" stop-opacity=".8"/>
        <stop offset="100%" stop-color="var(--metal)" stop-opacity=".22"/>
      </linearGradient>
      <radialGradient id="ds-halo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#4D6BFE" stop-opacity=".32"/>
        <stop offset="62%" stop-color="#38BDF8" stop-opacity=".12"/>
        <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="160" cy="118" r="98" fill="url(#ds-halo)"/>
    <ellipse class="ds-orbit ds-orbit-1" cx="160" cy="128" rx="134" ry="54" transform="rotate(-11 160 128)" stroke="url(#ds-orbit-grad)" stroke-width="1.5"/>
    <ellipse class="ds-orbit ds-orbit-2" cx="160" cy="128" rx="110" ry="40" transform="rotate(9 160 128)" stroke="var(--metal)" stroke-opacity=".36" stroke-width="1.1"/>
    <circle class="ds-ripple" cx="160" cy="120" r="38" stroke="var(--metal)" stroke-width="2"/>
    <g class="ds-constellation" stroke="var(--metal)" stroke-opacity=".45" stroke-width="1">
      <path d="M26 56 L66 36 L100 50 M228 40 L276 62 L266 106"/>
      <circle class="ds-cnode" cx="26" cy="56" r="3" fill="var(--metal)"/>
      <circle class="ds-cnode" cx="66" cy="36" r="2.2" fill="var(--accent)"/>
      <circle class="ds-cnode" cx="100" cy="50" r="2.5" fill="var(--metal)"/>
      <circle class="ds-cnode" cx="228" cy="40" r="2.4" fill="var(--accent)"/>
      <circle class="ds-cnode" cx="276" cy="62" r="3" fill="var(--metal)"/>
      <circle class="ds-cnode" cx="266" cy="106" r="2.2" fill="var(--accent)"/>
    </g>
    <g class="ds-whale-actor">
      <image class="ds-mascot-gif" href="${WHALECHAN_GIF_DATA_URI}" x="46" y="4" width="228" height="228" preserveAspectRatio="xMidYMid meet"/>
    </g>
    <g class="ds-bubbles">
      <path class="ds-bubble ds-b1" d="M258 84l2.4 5.8 5.8 2.4-5.8 2.4-2.4 5.8-2.4-5.8-5.8-2.4 5.8-2.4z" fill="#FDE68A"/>
      <path class="ds-bubble ds-b2" d="M62 76l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z" fill="#7DD3FC"/>
      <circle class="ds-bubble ds-b3" cx="274" cy="138" r="2.8" fill="#7DD3FC"/>
      <circle class="ds-bubble ds-b4" cx="50" cy="152" r="2.4" fill="#FDE68A"/>
    </g>
  </svg>
  <span class="ds-whisper" id="ds-whisper" role="status" aria-live="polite">小鲸娘伴写中 · 点我互动 ✨</span>
</button>`
}

function toolbar(model: NovelArchiveModel): string {
  const swatches = (Object.keys(paletteLabel) as ArchiveTheme[]).map(theme => {
    const label = theme === model.genreTheme && theme !== DEFAULT_ARCHIVE_PALETTE
      ? `${paletteLabel[theme]}（题材推荐）`
      : theme === DEFAULT_ARCHIVE_PALETTE
        ? `${paletteLabel[theme]}（默认）`
        : paletteLabel[theme]
    return `<button type="button" class="swatch" data-palette="${theme}" aria-pressed="${theme === DEFAULT_ARCHIVE_PALETTE ? 'true' : 'false'}" aria-label="${label}" title="${label}"></button>`
  }).join('')
  return `<header class="toolbar">
  <div class="brand">
    <button type="button" class="seal ds-seal" id="ds-seal-btn" aria-label="DeepSeek Story Weaver 蓝鲸徽章" title="DeepSeek Story Weaver">${deepseekWhaleSvg('ds-whale')}</button>
    <strong>生成档案</strong>
    <span class="ds-pill">DeepSeek · Story Weaver</span>
  </div>
  <div class="tools">
    <div class="swatches" role="group" aria-label="色盘">${swatches}</div>
    <button type="button" id="theme-toggle" aria-pressed="false">夜间</button>
    <button type="button" id="mode-toggle" aria-pressed="false">沉浸阅读</button>
    <label class="search"><span class="sr">搜索档案</span><input id="search" type="search" placeholder="搜索设定、伏笔、章纲" autocomplete="off"><output id="hit-count" aria-live="polite"></output><button type="button" id="search-clear" hidden>清除</button></label>
  </div>
  <div class="progress" id="progress" hidden><span id="progress-bar"></span></div>
</header>`
}

function header(model: NovelArchiveModel): string {
  const stats = model.stats
  const open = stats.foreshadowOpen
  const hasChapters = model.chapters.length > 0
  const hasGraph = model.relationships.nodes.length > 0
  return `<header class="bookhead ds-hero" id="hero-card">
  <div class="bookhead-grid">
    <div class="bookhead-copy">
      <div class="eyebrow"><span class="ds-eyebrow-badge">${deepseekWhaleSvg('ds-whale ds-whale-xs')}DeepSeek Harness · Story Weaver</span><span class="eyebrow-sep" aria-hidden="true">·</span><span>${escapeHtml(model.modelLabel)} · 截至 ${escapeHtml(model.updatedAt)}</span></div>
      <h1 class="book">${escapeHtml(model.title)}</h1>
      ${model.synopsis.length > 0 ? `<p class="synopsis">${escapeHtml(model.synopsis)}</p>` : '<p class="synopsis muted">简介会在大纲或创意简报定稿后出现在这里。</p>'}
      <div class="hero-ctas">
        ${hasChapters
          ? '<button type="button" class="cta-primary" id="hero-read-cta"><span>开始沉浸阅读</span><span class="cta-arrow" aria-hidden="true">→</span></button>'
          : '<a class="cta-primary" href="#settings"><span>浏览设定档案</span><span class="cta-arrow" aria-hidden="true">→</span></a>'}
        <a class="cta-ghost" href="${hasGraph ? '#rel-panel' : '#outline'}"><span>${hasGraph ? '探索人物关系网' : '查看全书大纲'}</span><span class="cta-sub" aria-hidden="true">↗</span></a>
      </div>
    </div>
    ${heroDeepseekScene()}
  </div>
  <div class="stats">
    ${stat(stats.settingCount, '个设定维度')}
    ${stat(stats.chapterCount, `章 · ${stats.partCount} 部`)}
    ${stat(stats.foreshadowTotal, `条伏笔义务${stats.foreshadowTotal > 0 ? `（${open} 条未兑现）` : ''}`)}
    ${stat(stats.appliedChapterCount, '章正文已发布')}
    ${stat(formatCount(stats.publishedWords), '字已发布')}
  </div>
  <nav class="pipeline" aria-label="生成阶段">
    ${station('settings', '一', '设定', stats.settingCount > 0 ? `${stats.settingCount} 个维度` : '尚未生成', stats.settingCount === 0)}
    ${station('outline', '二', '大纲', model.bookOutline === null ? '尚未生成' : `第 ${model.bookOutline.revision} 版 · ${model.bookOutline.chapterCount} 章`, model.bookOutline === null)}
    ${station('chapter-outlines', '三', '章纲', model.chapterOutlines.length > 0 ? chapterSpan(model.chapterOutlines.map(item => item.chapterNumber)) : '尚未生成', model.chapterOutlines.length === 0)}
    ${station('bodies', '四', '正文', model.chapters.length > 0 ? chapterSpan(model.chapters.map(item => item.chapterNumber)) : '尚未生成', model.chapters.length === 0)}
  </nav>
</header>`
}

function settingsSection(model: NovelArchiveModel): string {
  const settings = model.settings
  return `<section class="stage" id="settings">
  <div class="node" aria-hidden="true">一</div>
  <div class="stage-head"><h2>设定</h2></div>
  <div class="flow"><span class="step">按依赖顺序逐维生成</span><span class="arrow">›</span><span class="step">汇编设定文档</span></div>
  ${settings.length === 0 ? placeholder('设定尚未定稿。跑完设定后，维度目录会按代码分组出现在这里。') : explorer(settings)}
  ${relationshipPanel(model)}
</section>`
}

function explorer(settings: readonly ArchiveSetting[]): string {
  const buttons: string[] = []
  const panes: string[] = []
  let previous = ''
  settings.forEach((setting, index) => {
    const group = groups.find(item => setting.code.startsWith(item.prefix))?.prefix ?? 'other'
    if (previous !== '' && group !== previous) buttons.push('<span class="dimsep" aria-hidden="true"></span>')
    if (group !== previous) {
      const label = groups.find(item => item.prefix === group)?.label ?? '其他'
      buttons.push(`<span class="grouplabel">${label}</span>`)
    }
    previous = group
    const selected = index === 0
    buttons.push(`<button class="dimbtn" role="tab" id="tab-${attr(setting.code)}" aria-controls="pane-${attr(setting.code)}" aria-selected="${selected ? 'true' : 'false'}" data-dim="${attr(setting.code)}" data-search="setting"><code>${escapeHtml(setting.code)}</code>${escapeHtml(setting.title)}</button>`)
    const deps = setting.dependencies.length === 0 ? '' : `<p class="deps">承接：${setting.dependencies.map(code => `<button type="button" class="deplink" data-dim="${attr(code)}">${escapeHtml(code)}</button>`).join('')}</p>`
    const visibleFacts = setting.facts.filter(fact => !syntheticBatchFact.test(fact.id))
    const facts = visibleFacts.length === 0 ? '' : `<ul class="facts">${visibleFacts.map(fact => `<li><code>${escapeHtml(fact.id)}</code>${escapeHtml(fact.statement)}</li>`).join('')}</ul>`
    panes.push(`<div class="dimpane" role="tabpanel" id="pane-${attr(setting.code)}" aria-labelledby="tab-${attr(setting.code)}" data-search="setting"${selected ? '' : ' hidden'}><div class="panehead"><code>${escapeHtml(setting.code)}</code><h3>${escapeHtml(setting.title)}</h3></div>${deps}<div class="md">${renderMarkdown(setting.markdown)}</div>${facts}</div>`)
  })
  return `<div class="panel explorer"><div class="dimlist" role="tablist" aria-label="设定维度">${buttons.join('')}</div><div class="dimpanes">${panes.join('')}</div></div>`
}

function relationshipPanel(model: NovelArchiveModel): string {
  const graph = model.relationships
  if (graph.nodes.length === 0) return `<div class="panel"><h3>人物关系</h3><p class="muted">还没有可绘制的人物。定稿续写快照或角色设定后，关系网会自动铺开。</p></div>`
  return `<div class="panel relpanel" id="rel-panel">
  <div class="relhead"><h3>人物关系</h3><span class="label">${graph.source.length > 0 ? `来源：${escapeHtml(graph.source)} · ` : ''}悬停或点按人物、连线查看</span></div>
  <div class="relwrap"><div class="scroll">${relationshipSvg(graph.nodes, graph.edges)}</div><div class="tip" role="tooltip" hidden></div></div>
</div>`
}

interface GraphPoint { readonly x: number; readonly y: number }
interface PlacedPerson { readonly person: ArchivePerson; readonly x: number; readonly y: number }
interface DrawnEdge {
  readonly id: string
  readonly label: string
  readonly aria: string
  readonly curved: boolean
  readonly path: string
  readonly line: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number } | undefined
  readonly candidates: readonly GraphPoint[]
}

function relationshipSvg(nodes: readonly ArchivePerson[], edges: NovelArchiveModel['relationships']['edges']): string {
  const laid = layoutPeople(nodes)
  const byId = new Map(laid.placed.map(item => [item.person.id, item]))
  const hero = laid.placed.find(item => item.person.hero) ?? laid.placed[0]
  const drawn = edges.flatMap(edge => {
    const left = byId.get(edge.a)
    const right = byId.get(edge.b)
    return left === undefined || right === undefined ? [] : [drawEdge(edge, left, right, hero, laid.placed)]
  })
  const labels = placeEdgeLabels(drawn, laid.placed)
  const lines = drawn.map(edge => edge.curved
    ? `<path class="edge" data-edge="${edge.id}" d="${edge.path}"/><text class="elabel" data-edge="${edge.id}" x="${round(labels.get(edge.id)?.x ?? 0)}" y="${round(labels.get(edge.id)?.y ?? 0)}" text-anchor="middle">${escapeHtml(edge.label)}</text><path class="hit" data-edge="${edge.id}" tabindex="0" aria-label="${escapeHtml(edge.aria)}" d="${edge.path}"/>`
    : `<line class="edge" data-edge="${edge.id}" x1="${round(edge.line?.x1 ?? 0)}" y1="${round(edge.line?.y1 ?? 0)}" x2="${round(edge.line?.x2 ?? 0)}" y2="${round(edge.line?.y2 ?? 0)}"/><text class="elabel" data-edge="${edge.id}" x="${round(labels.get(edge.id)?.x ?? 0)}" y="${round(labels.get(edge.id)?.y ?? 0)}" text-anchor="middle">${escapeHtml(edge.label)}</text><line class="hit" data-edge="${edge.id}" tabindex="0" aria-label="${escapeHtml(edge.aria)}" x1="${round(edge.line?.x1 ?? 0)}" y1="${round(edge.line?.y1 ?? 0)}" x2="${round(edge.line?.x2 ?? 0)}" y2="${round(edge.line?.y2 ?? 0)}"/>`)
  const people = laid.placed.map(item => {
    const boxX = item.x - 74
    const boxY = item.y - 30
    const heroClass = item.person.hero ? ' hero' : ''
    return `<g class="person" data-node="${attr(item.person.id)}" tabindex="0" role="button" aria-label="${escapeHtml(item.person.name)}"><rect class="nbox${heroClass}" x="${round(boxX)}" y="${round(boxY)}" width="148" height="60" rx="10"/><text class="nname${heroClass}" x="${round(item.x)}" y="${round(item.y - 2)}" text-anchor="middle">${escapeHtml(clip(item.person.name, 8))}</text><text class="nrole${heroClass}" x="${round(item.x)}" y="${round(item.y + 18)}" text-anchor="middle">${escapeHtml(clip(item.person.role || '人物', 10))}</text></g>`
  })
  return `<svg class="rel" viewBox="0 0 ${laid.width} ${laid.height}" role="img" aria-label="人物关系图">${lines.join('')}${people.join('')}</svg>`
}

function drawEdge(
  edge: NovelArchiveModel['relationships']['edges'][number],
  left: PlacedPerson,
  right: PlacedPerson,
  hero: PlacedPerson | undefined,
  people: readonly PlacedPerson[],
): DrawnEdge {
  const id = attr(edge.id)
  const label = edge.type.length > 18 ? `${edge.type.slice(0, 18)}…` : edge.type
  const touchesHero = hero !== undefined && (left.person.id === hero.person.id || right.person.id === hero.person.id)
  const mid = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }
  const nearHero = hero !== undefined && !touchesHero && Math.hypot(mid.x - hero.x, mid.y - hero.y) < 120
  if (nearHero && hero !== undefined) {
    let dx = mid.x - hero.x
    let dy = mid.y - hero.y
    let length = Math.hypot(dx, dy)
    if (length < 1) {
      dx = right.y - left.y
      dy = left.x - right.x
      length = Math.hypot(dx, dy) || 1
    }
    const control = { x: mid.x + (dx / length) * 110, y: mid.y + (dy / length) * 110 }
    const path = `M ${round(left.x)} ${round(left.y)} Q ${round(control.x)} ${round(control.y)} ${round(right.x)} ${round(right.y)}`
    return { id, label, aria: edge.type, curved: true, path, line: undefined, candidates: curveLabelCandidates(left, control, right, hero, people) }
  }
  const radial = touchesHero && hero !== undefined
    ? pointAt(left.person.id === hero.person.id ? left : right, left.person.id === hero.person.id ? right : left, 0.56)
    : { x: mid.x, y: mid.y - 14 }
  const outward = perpendicular(left, right, 18)
  return {
    id, label, aria: edge.type, curved: false, path: '',
    line: { x1: left.x, y1: left.y, x2: right.x, y2: right.y },
    candidates: [radial, { x: radial.x + outward.x, y: radial.y + outward.y }, { x: radial.x - outward.x, y: radial.y - outward.y }, pointAt(left, right, 0.42), pointAt(left, right, 0.7)],
  }
}

function curveLabelCandidates(from: GraphPoint, control: GraphPoint, to: GraphPoint, hero: GraphPoint, people: readonly GraphPoint[]): GraphPoint[] {
  const points: GraphPoint[] = []
  for (const t of [0.5, 0.35, 0.65, 0.28, 0.72]) {
    const at = quadraticAt(from, control, to, t)
    const away = { x: at.x - hero.x, y: at.y - hero.y }
    const length = Math.hypot(away.x, away.y) || 1
    points.push(at, { x: at.x + (away.x / length) * 22, y: at.y + (away.y / length) * 22 }, { x: at.x + (away.x / length) * 40, y: at.y + (away.y / length) * 40 })
  }
  const nearest = people.filter(person => person !== from && person !== to).sort((left, right) => Math.hypot(left.x - control.x, left.y - control.y) - Math.hypot(right.x - control.x, right.y - control.y))[0]
  if (nearest !== undefined) {
    const mid = quadraticAt(from, control, to, 0.5)
    const dx = mid.x - nearest.x
    const dy = mid.y - nearest.y
    const length = Math.hypot(dx, dy) || 1
    points.push({ x: mid.x + (dx / length) * 36, y: mid.y + (dy / length) * 36 })
  }
  return points
}

function quadraticAt(from: GraphPoint, control: GraphPoint, to: GraphPoint, t: number): GraphPoint {
  const stay = 1 - t
  return {
    x: stay * stay * from.x + 2 * stay * t * control.x + t * t * to.x,
    y: stay * stay * from.y + 2 * stay * t * control.y + t * t * to.y,
  }
}

function placeEdgeLabels(edges: readonly DrawnEdge[], people: readonly PlacedPerson[]): Map<string, GraphPoint> {
  const nodes = people.map(person => ({ x: person.x - 74 - 8, y: person.y - 30 - 8, w: 164, h: 76 }))
  const placed: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[] = []
  const chosen = new Map<string, GraphPoint>()
  for (const edge of edges) {
    const size = { w: Math.max(52, [...edge.label].length * 13 + 12), h: 22 }
    const point = firstClearLabel(edge.candidates, size, nodes, placed) ?? nudgeLabel(edge.candidates[0] ?? { x: 0, y: 0 }, size, nodes, placed)
    chosen.set(edge.id, point)
    placed.push({ x: point.x - size.w / 2, y: point.y - 16, ...size })
  }
  return chosen
}

function firstClearLabel(
  candidates: readonly GraphPoint[],
  size: { readonly w: number; readonly h: number },
  nodes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
  placed: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
): GraphPoint | undefined {
  for (const candidate of candidates) {
    if (labelClear(candidate, size, nodes, placed)) return candidate
  }
  return undefined
}

function nudgeLabel(
  origin: GraphPoint,
  size: { readonly w: number; readonly h: number },
  nodes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
  placed: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
): GraphPoint {
  for (let ring = 1; ring <= 8; ring += 1) {
    const distance = ring * 18
    for (let step = 0; step < 12; step += 1) {
      const angle = (step / 12) * Math.PI * 2
      const point = { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance }
      if (labelClear(point, size, nodes, placed)) return point
    }
  }
  return origin
}

function labelClear(
  point: GraphPoint,
  size: { readonly w: number; readonly h: number },
  nodes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
  placed: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
): boolean {
  const box = { x: point.x - size.w / 2, y: point.y - 16, w: size.w, h: size.h }
  if (nodes.some(node => boxesOverlap(box, node))) return false
  if (placed.some(label => Math.abs(point.x - (label.x + label.w / 2)) < 44 && Math.abs(point.y - (label.y + 16)) < 20)) return false
  return !placed.some(label => boxesOverlap(box, label))
}

function boxesOverlap(
  left: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  right: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
): boolean {
  return left.x < right.x + right.w && left.x + left.w > right.x && left.y < right.y + right.h && left.y + left.h > right.y
}

function pointAt(from: { readonly x: number; readonly y: number }, to: { readonly x: number; readonly y: number }, t: number): { readonly x: number; readonly y: number } {
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
}

function perpendicular(from: { readonly x: number; readonly y: number }, to: { readonly x: number; readonly y: number }, distance: number): { readonly x: number; readonly y: number } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy) || 1
  return { x: (-dy / length) * distance, y: (dx / length) * distance }
}

function layoutPeople(nodes: readonly ArchivePerson[]): { readonly width: number; readonly height: number; readonly placed: { readonly person: ArchivePerson; readonly x: number; readonly y: number }[] } {
  const hero = nodes.find(item => item.hero) ?? nodes[0]
  if (hero === undefined) return { width: 760, height: 80, placed: [] }
  const others = nodes.filter(item => item !== hero)
  if (others.length === 0) return { width: 760, height: 180, placed: [{ person: hero, x: 380, y: 90 }] }
  if (others.length === 1) return { width: 760, height: 220, placed: [{ person: hero, x: 220, y: 110 }, { person: others[0]!, x: 540, y: 110 }] }
  const chord = 184
  const radius = Math.max(210, chord / (2 * Math.sin(Math.PI / others.length)))
  const rx = radius
  const ry = Math.max(156, radius * 0.64)
  const width = Math.ceil(rx * 2 + 220)
  const height = Math.ceil(ry * 2 + 160)
  const cx = width / 2
  const cy = height / 2 + 6
  return {
    width, height,
    placed: [{ person: hero, x: cx, y: cy }, ...others.map((person, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / others.length
      return { person, x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) }
    })],
  }
}

function outlineSection(model: NovelArchiveModel): string {
  const book = model.bookOutline
  if (book === null) {
    return `<section class="stage" id="outline"><div class="node" aria-hidden="true">二</div><div class="stage-head"><h2>大纲</h2></div>${placeholder('全书大纲尚未定稿。')}</section>`
  }
  const parts = book.parts.length === 0 ? '' : partBar(book.parts)
  const goals = book.goals.length === 0 ? '' : `<div class="panel"><div class="label">阶段目标</div><ul class="plain">${book.goals.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>`
  const budget = book.targetWords === null && book.minWords === null ? '' : `<div class="panel"><div class="label">字数预算</div>${book.targetWords === null ? '' : `<p class="big-num num">每章目标 ${formatCount(book.targetWords)} 字</p>`}${book.minWords !== null && book.maxWords !== null ? `<p class="muted num">区间 ${formatCount(book.minWords)}–${formatCount(book.maxWords)} 字</p>` : ''}</div>`
  const arcs = book.arcs.length === 0 ? '' : `<div class="panel"><div class="label">人物弧线</div><div class="arcs">${book.arcs.map(item => `<div class="arcitem"><b>${escapeHtml(item.character)}</b><p>${escapeHtml(item.development)}</p></div>`).join('')}</div></div>`
  const foreshadows = book.foreshadows.length === 0 ? '' : `<details class="panel sec"><summary>伏笔设计（埋设 → 回收）</summary><div class="scroll"><table><thead><tr><th>编号</th><th>埋设</th><th>回收</th></tr></thead><tbody>${book.foreshadows.map(item => `<tr><td class="num">${escapeHtml(item.id)}</td><td>${escapeHtml(item.plant)}</td><td>${escapeHtml(item.payoff)}</td></tr>`).join('')}</tbody></table></div></details>`
  const obligations = book.obligations.length === 0 ? '' : obligationLedger(book.obligations)
  const style = book.styleDirectives.length === 0 && book.avoidList.length === 0 ? '' : `<details class="panel sec"><summary>文风指令</summary><div class="stylecards">${book.styleDirectives.map(item => `<div class="stylecard"><b>${escapeHtml(item.title)}</b><p>${escapeHtml(item.text)}</p></div>`).join('')}</div>${book.avoidList.length === 0 ? '' : `<div class="label avoid-label">避免</div><ul class="plain">${book.avoidList.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`}</details>`
  return `<section class="stage" id="outline">
  <div class="node" aria-hidden="true">二</div>
  <div class="stage-head"><h2>大纲</h2></div>
  <div class="flow"><span class="step">候选与裁决</span><span class="arrow">›</span><span class="step">分部大纲</span><span class="arrow">›</span><span class="step">伏笔义务台账</span><span class="arrow">›</span><span class="step">文风指令</span></div>
  ${pitchPanel(book.pitch)}
  ${book.synopsis.length > 0 ? `<div class="panel"><div class="label">主线</div><p class="lead">${escapeHtml(book.synopsis)}</p></div>` : ''}
  ${parts}
  <div class="grid g2">${goals}${budget}</div>
  ${arcs}
  ${book.ending.length > 0 ? `<div class="panel"><div class="label">终局</div><p>${escapeHtml(book.ending)}</p></div>` : ''}
  ${foreshadows}
  ${obligations}
  ${style}
</section>`
}

/**
 * Market hook card. A historical outline with no pitch contributes nothing, including no empty shell.
 * @param pitch - Version-24/25 hook card, when the applied outline recorded one.
 * @returns The panel markup, or an empty string when there is nothing to show.
 */
function pitchPanel(pitch: ArchiveBookOutlinePitch | undefined): string {
  if (pitch === undefined) return ''
  const titles = pitchTitles(pitch.titleOptions)
  const hook = pitchQuote(pitch.oneLineHook)
  const genes = pitchGenes(pitch.storyGenes)
  const relation = pitchLock(pitch.coreRelationLock)
  const duo = pitchDuo(pitch.cheatExamples, pitch.mustSeeScenes)
  const openings = pitchOpenings(pitch.openingOptions)
  const body = [titles, hook, genes, relation, duo, openings].filter(item => item.length > 0).join('')
  if (body.length === 0) return ''
  return `<div class="panel pitch-panel" id="pitch-card" data-pitch="true"><div class="label">卖点与钩子 · 市场卡</div>${body}</div>`
}

function pitchTitles(values: readonly string[] | undefined): string {
  const titles = filledList(values)
  if (titles.length === 0) return ''
  return `<div class="pitch-block"><div class="label">候选书名</div><div class="pitch-titles">${titles.map(item => `<span class="pitch-title">${escapeHtml(item)}</span>`).join('')}</div></div>`
}

function pitchQuote(value: string | undefined): string {
  const hook = filled(value)
  return hook === undefined ? '' : `<blockquote class="pitch-hook">${escapeHtml(hook)}</blockquote>`
}

function pitchGenes(genes: ArchiveStoryGenes | undefined): string {
  if (genes === undefined) return ''
  const emotions = filledList(genes.emotionTags)
  const keywords = filledList(genes.keywordPool)
  const ultimate = filled(genes.ultimateHook)
  if (emotions.length === 0 && keywords.length === 0 && ultimate === undefined) return ''
  const emotionPills = emotions.length === 0 ? '' : `<div class="pitch-pills" data-pitch-emotions="true">${emotions.map(item => `<span class="pitch-pill">${escapeHtml(item)}</span>`).join('')}</div>`
  const keywordPills = keywords.length === 0 ? '' : `<div class="pitch-pills" data-pitch-keywords="true">${keywords.map(item => `<span class="pitch-pill keyword">${escapeHtml(item)}</span>`).join('')}</div>`
  const hook = ultimate === undefined ? '' : `<p class="pitch-ultimate"><span class="pitch-ultimate-k">终极钩子</span><span>${escapeHtml(ultimate)}</span></p>`
  return `<div class="pitch-genes"><div class="label">作品基因</div>${emotionPills}${keywordPills}${hook}</div>`
}

function pitchLock(value: string | undefined): string {
  const text = filled(value)
  return text === undefined ? '' : `<div class="pitch-lock"><div class="label">核心关系互锁</div><p>${escapeHtml(text)}</p></div>`
}

function pitchDuo(cheats: readonly string[] | undefined, scenes: readonly string[] | undefined): string {
  const cheatCard = pitchColumn('金手指玩法画面', cheats, 'pitch-cheats')
  const sceneCard = pitchColumn('必看名场面', scenes, 'pitch-scenes')
  if (cheatCard.length === 0 && sceneCard.length === 0) return ''
  return `<div class="grid g2 pitch-duo">${cheatCard}${sceneCard}</div>`
}

function pitchColumn(label: string, values: readonly string[] | undefined, marker: string): string {
  const items = filledList(values)
  if (items.length === 0) return ''
  return `<div class="pitch-col" data-${marker}="true"><div class="label">${label}</div><ol>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ol></div>`
}

function pitchOpenings(values: readonly ArchiveOpeningOption[] | undefined): string {
  const openings = (values ?? []).flatMap(item => {
    const style = filled(item.style)
    const preview = filled(item.preview)
    return style === undefined || preview === undefined ? [] : [{ style, preview }]
  })
  if (openings.length === 0) return ''
  const cards = openings.map(item => `<article class="pitch-opening" data-opening-style="${escapeHtml(item.style)}"><span class="pitch-style">${escapeHtml(item.style)}</span><p>${escapeHtml(item.preview)}</p></article>`).join('')
  return `<div class="pitch-block"><div class="label">黄金开篇候选（三选一）</div><div class="pitch-openings">${cards}</div></div>`
}

function filled(value: string | undefined): string | undefined {
  const text = value?.trim() ?? ''
  return text.length === 0 ? undefined : text
}

function filledList(values: readonly string[] | undefined): readonly string[] {
  return (values ?? []).map(item => item.trim()).filter(item => item.length > 0)
}

function partBar(parts: readonly ArchivePart[]): string {
  const buttons = parts.map((part, index) => `<button class="seg" style="flex:${part.width} 1 0" data-part="${index}" aria-pressed="${index === 0 ? 'true' : 'false'}"><span class="part">${escapeHtml(part.name)}</span><span class="rng">第 ${part.fromChapter}–${part.toChapter} 章</span></button>`).join('')
  const panes = parts.map((part, index) => `<div class="partpane" data-part="${index}"${index === 0 ? '' : ' hidden'}><h4>${escapeHtml(part.name)}<span class="rng">第 ${part.fromChapter}–${part.toChapter} 章</span></h4><ul>${part.events.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>`).join('')
  return `<div class="panel"><div class="label">分部大纲 · 点选一部查看章节</div><div class="segbar">${buttons}</div><div class="partpanes">${panes}</div></div>`
}

function obligationLedger(rows: readonly ArchiveObligation[]): string {
  const open = rows.filter(item => item.status === 'open').length
  const items = rows.map(item => `<li data-status="${item.status}" data-search="obligation"><span class="pill ${item.status}">${item.status === 'satisfied' ? '已兑现' : '未兑现'}</span><span class="otype">${escapeHtml(item.type)}</span><span>${escapeHtml(item.text)}</span></li>`).join('')
  return `<div class="panel" id="obligations"><div class="relhead"><h3>伏笔义务台账 · ${rows.length} 条</h3><div class="filters" role="group" aria-label="筛选伏笔"><button type="button" data-filter="all" aria-pressed="true">全部</button><button type="button" data-filter="open" aria-pressed="false">未兑现 ${open}</button><button type="button" data-filter="satisfied" aria-pressed="false">已兑现 ${rows.length - open}</button></div></div><ul class="obl">${items}</ul></div>`
}

function chapterOutlineSection(model: NovelArchiveModel): string {
  const cards = model.chapterOutlines
  const body = cards.length === 0 ? placeholder('章纲尚未定稿。') : `<div class="grid g2">${cards.map(card => outlineCard(card)).join('')}</div>`
  return `<section class="stage" id="chapter-outlines"><div class="node" aria-hidden="true">三</div><div class="stage-head"><h2>章纲</h2></div><div class="flow"><span class="step">提案</span><span class="arrow">›</span><span class="step">评审</span><span class="arrow">›</span><span class="step">定稿</span></div>${body}</section>`
}

function outlineCard(card: ArchiveChapterOutline): string {
  const meta = [
    card.purpose.length > 0 ? `<li>目的：${escapeHtml(card.purpose)}</li>` : '',
    card.openingState.length > 0 ? `<li>开场状态：${escapeHtml(card.openingState)}</li>` : '',
    card.closingState.length > 0 ? `<li>收束状态：${escapeHtml(card.closingState)}</li>` : '',
    card.targetWords !== null ? `<li>目标字数：${formatCount(card.targetWords)}</li>` : '',
    card.hook.length > 0 || card.hookType.length > 0 ? `<li>章末钩子：${card.hookType.length > 0 ? `<span class="pill open">${escapeHtml(card.hookType)}</span> ` : ''}${escapeHtml(card.hook)}</li>` : '',
  ].filter(item => item.length > 0).join('')
  const details = [
    card.dapc === null ? '' : fold('主角 DAPC', `<ul class="plain"><li>Desire：${escapeHtml(card.dapc.desire)}</li><li>Action：${escapeHtml(card.dapc.action)}</li><li>Price：${escapeHtml(card.dapc.price)}</li><li>Change：${escapeHtml(card.dapc.change)}</li></ul>`),
    card.emotion.length === 0 ? '' : fold('情感动机', `<p>${escapeHtml(card.emotion)}</p>`),
    card.conflicts.length === 0 ? '' : fold('三层冲突', card.conflicts.map(item => `<p>${item.sceneId.length > 0 ? `<code>${escapeHtml(item.sceneId)}</code> ` : ''}${escapeHtml(item.text)}</p>`).join('')),
    card.openingMission.length === 0 ? '' : fold('开篇使命', `<p>${escapeHtml(card.openingMission)}</p>`),
    card.interactions.length === 0 ? '' : fold('角色互动兑现', `<p>${escapeHtml(card.interactions)}</p>`),
    card.scenes.length === 0 ? '' : fold('逐场景', card.scenes.map(scene => `<div class="kcard"><b>${escapeHtml(scene.id)}</b><p>${escapeHtml(scene.purpose)}</p><p>${escapeHtml(scene.action)}</p>${scene.pressure.length > 0 ? `<p>压力：${escapeHtml(scene.pressure)}</p>` : ''}${scene.turn.length > 0 ? `<p>转折：${escapeHtml(scene.turn)}</p>` : ''}${scene.valueShift.length > 0 ? `<p>价值变化：${escapeHtml(scene.valueShift)}</p>` : ''}</div>`).join('')),
  ].filter(item => item.length > 0).join('')
  return `<article class="panel chap" id="outline-${card.chapterNumber}" data-search="outline"><div class="label">第 ${card.chapterNumber} 章 · v${card.revision}</div><h3>${escapeHtml(card.title)}</h3>${meta.length > 0 ? `<div class="md"><ul>${meta}</ul></div>` : ''}${details}</article>`
}

function bodySection(model: NovelArchiveModel): string {
  if (model.chapters.length === 0) {
    return `<section class="stage" id="bodies"><div class="node" aria-hidden="true">四</div><div class="stage-head"><h2>正文</h2></div>${placeholder('正文尚未发布。定稿的章节会出现在这里，也可切到沉浸阅读。')}</section>`
  }
  const tabs = model.chapters.map((chapter, index) => `<button class="chtab" role="tab" id="chtab-${chapter.chapterNumber}" aria-controls="chpanel-${chapter.chapterNumber}" aria-selected="${index === 0 ? 'true' : 'false'}" data-ch="${chapter.chapterNumber}">第${chapter.chapterNumber}章 ${escapeHtml(clip(chapter.title, 12))}</button>`).join('')
  const panels = model.chapters.map((chapter, index) => chapterPanel(chapter, index !== 0)).join('')
  const diagnostics = model.diagnostics === null ? '' : diagnosticsPanel(model.diagnostics)
  return `<section class="stage" id="bodies"><div class="node" aria-hidden="true">四</div><div class="stage-head"><h2>正文</h2></div><div class="flow"><span class="step">起草</span><span class="arrow">›</span><span class="step">评审</span><span class="arrow">›</span><span class="step">原子发布</span></div>${diagnostics}<div class="chtabs" role="tablist" aria-label="章节">${tabs}</div>${panels}</section>`
}

function diagnosticsPanel(diagnostics: NovelDiagnosticsReport): string {
  const golden = diagnostics.goldenThree
  const dimensions = golden === null ? '' : `<div class="dx-golden">${golden.dimensions.map(dimension => `<article class="dx-dim">
  <div class="dx-dim-top"><b>${escapeHtml(dimension.label)}</b><span class="dx-grade dx-${diagnosticGradeClass(dimension.grade)}">${escapeHtml(dimension.grade)}</span></div>
  <div class="dx-meter" role="img" aria-label="${escapeHtml(dimension.label)} ${dimension.score} 分"><span style="width:${Math.max(2, Math.min(100, dimension.score))}%"></span></div>
  <div class="dx-dim-score"><b>${dimension.score}</b><span>/ 100</span></div>
  <p>${escapeHtml(dimension.detail)}</p>
</article>`).join('')}</div>`
  const readability = diagnostics.readability
  const metrics: readonly { readonly label: string; readonly value: string; readonly hint: string }[] = [
    { label: '短段比例', value: percentText(readability.shortParagraphRatio), hint: '≤120 字短段 · 建议 ≥60%' },
    { label: '对话占比', value: percentText(readability.dialogueRatio), hint: '引号内汉字 · 建议 15–35%' },
    { label: '非视觉感官', value: percentText(readability.nonVisualSensoryRate), hint: '含气味/声/触/体感章占比' },
    { label: '内心停顿', value: percentText(readability.interiorityChapterRate), hint: '含情绪心理纵深章占比' },
    { label: '章末钩子率', value: percentText(readability.chapterEndHookRate), hint: '章末 ≥60 分占比' },
    { label: '平均段长', value: `${readability.averageParagraphHan} 字`, hint: '移动端建议 ≤120 字' },
    { label: '最长段', value: `${readability.longestParagraphHan} 字`, hint: '纯说教 >220 字建议拆分' },
    { label: '字数一致性', value: percentText(readability.chapterWordConsistency), hint: '1.00 为完全一致' },
  ]
  const rows = diagnostics.chapters.map(chapter => `<tr>
  <td>第${chapter.chapterNumber}章${chapter.title.length > 0 ? ` ${escapeHtml(clip(chapter.title, 10))}` : ''}</td>
  <td class="num">${chapter.hanChars}</td>
  <td class="num">${percentText(chapter.shortParagraphRatio)}</td>
  <td class="num">${percentText(chapter.dialogueRatio)}</td>
  <td class="num">${chapter.nonVisualSensoryHits}</td>
  <td class="num">${chapter.interiorityBlocks}</td>
  <td class="num"><span class="dx-dot dx-${diagnosticGradeClass(chapter.endHookGrade)}"></span>${chapter.endHookScore}</td>
</tr>`).join('')
  const suggestions = diagnostics.suggestions.map(item => `<li>${escapeHtml(item)}</li>`).join('')
  const goldenLine = golden === null
    ? ''
    : `<p class="dx-golden-line">黄金三章：第 ${golden.chapterNumbers.join('、')} 章${golden.complete ? '（完整）' : '（部分章节）'} · 四维均分 <b>${golden.score}</b> · ${escapeHtml(golden.grade)}</p>`
  return `<aside class="panel dx" id="diagnostics" aria-labelledby="dx-title">
  <div class="dx-head">
    <div class="dx-head-copy">
      <span class="dx-chip">零 token · 本地统计</span>
      <h3 id="dx-title">创作体检与节奏诊断</h3>
      <p class="muted">黄金三章 4D 与移动端可读性，只作参考，不参与评审与采用判定。</p>
      ${goldenLine}
    </div>
    <div class="dx-overall dx-${diagnosticGradeClass(diagnostics.grade)}"><span>整体评级</span><b>${escapeHtml(diagnostics.grade)}</b><small>节奏趋势 · ${escapeHtml(readability.pacingTrend)}</small></div>
  </div>
  ${dimensions}
  <div class="dx-grid">${metrics.map(metric => `<div class="dx-metric"><span>${escapeHtml(metric.label)}</span><b>${escapeHtml(metric.value)}</b><small>${escapeHtml(metric.hint)}</small></div>`).join('')}</div>
  <div class="dx-suggest">
    <div class="label">优化建议</div>
    <ol class="dx-list">${suggestions}</ol>
  </div>
  <details class="dx-details"><summary>查看逐章体检（${diagnostics.chapterCount} 章 · ${diagnostics.hanChars} 字）</summary>
    <div class="dx-scroll"><table class="dx-table"><thead><tr><th>章节</th><th>字数</th><th>短段</th><th>对话</th><th>非视觉感官</th><th>内心块</th><th>章末钩子</th></tr></thead><tbody>${rows}</tbody></table></div>
  </details>
</aside>`
}

function diagnosticGradeClass(grade: PacingGrade): string {
  return grade === '优秀' ? 'good' : grade === '良好' ? 'ok' : 'warn'
}

function percentText(value: number): string {
  return `${Math.round(value * 100)}%`
}

function chapterPanel(chapter: ArchiveChapter, hidden: boolean): string {
  const plants = chapter.plants.length === 0 ? '' : `<div class="panel"><div class="label">本章伏笔</div><ul class="fl">${chapter.plants.map(item => `<li><span class="pill ${item.kind}">${item.kind === 'plant' ? '埋设' : item.kind === 'payoff' ? '回收' : '推进'}</span><span>${escapeHtml(item.text)}</span></li>`).join('')}</ul></div>`
  const timeline = chapter.timeline.length === 0 ? '' : `<div class="panel"><div class="label">本章时间线</div><ol class="tl">${chapter.timeline.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ol></div>`
  const people = chapter.characters.length === 0 ? '' : `<div class="panel"><div class="label">人物状态</div><div class="pgrid">${chapter.characters.map(item => `<div class="pcard" data-search="person"><b>${escapeHtml(item.name)}</b>${item.role.length > 0 ? `<span class="prole">${escapeHtml(item.role)}</span>` : ''}<p>${escapeHtml(item.state)}</p></div>`).join('')}</div></div>`
  const clues = chapter.clues.length === 0 ? '' : `<div class="panel"><div class="label">线索与信息</div><div class="pgrid">${chapter.clues.map(item => `<div class="kcard"><p>${escapeHtml(item)}</p></div>`).join('')}</div></div>`
  const prose = chapter.scenes.flatMap(scene => scene.paragraphs.map(paragraph => proseBlock(paragraph))).join('')
  const repair = chapter.repairCount > 0 ? `<p class="muted">本章定稿前曾返修 ${chapter.repairCount} 次，此处是已应用版本。</p>` : ''
  return `<div class="chpanel" role="tabpanel" id="chpanel-${chapter.chapterNumber}" aria-labelledby="chtab-${chapter.chapterNumber}" data-chapter="${chapter.chapterNumber}" data-title="${escapeHtml(chapter.title)}"${hidden ? ' hidden' : ''}>
  <h3 class="chtitle">第${chapter.chapterNumber}章 ${escapeHtml(chapter.title)}</h3>
  ${repair}
  <div class="panel"><div class="label">字数</div>${wordChart(chapter)}</div>
  <div class="grid g2">${timeline}${plants}</div>
  ${people}${clues}
  <div class="compare-row"><button type="button" class="compare" data-outline="${chapter.chapterNumber}" aria-expanded="false">对照本章章纲</button></div>
  <aside class="outline-pop" id="pop-${chapter.chapterNumber}" hidden><div class="label">本章章纲</div><p>${escapeHtml(chapter.outlineSummary || '这一章还没有章纲摘要。')}</p><a class="pop-link" href="#outline-${chapter.chapterNumber}">跳转到完整章纲卡片 →</a></aside>
  <details class="fulltext" id="full-${chapter.chapterNumber}"><summary>展开正文</summary><div class="prose">${prose}</div><button type="button" class="collapse" data-target="full-${chapter.chapterNumber}">收起正文</button></details>
</div>`
}

function wordChart(chapter: ArchiveChapter): string {
  const axis = niceCeil(Math.max(chapter.maxChapterWords, chapter.wordCount, 1) * 1.08)
  const width = 760
  const scale = (value: number) => Math.max(0, Math.min(width - 2, Math.round(value / axis * (width - 2))))
  const ticks = [0, Math.round(axis / 4), Math.round(axis / 2), Math.round(axis * 3 / 4), axis]
  const tickMarks = ticks.map(tick => `<line class="axis" x1="${scale(tick)}" y1="70" x2="${scale(tick)}" y2="78"/><text class="tick" x="${scale(tick)}" y="94" text-anchor="${tick === 0 ? 'start' : tick === axis ? 'end' : 'middle'}">${formatCount(tick)}</text>`).join('')
  const target = chapter.targetWords ?? Math.round((chapter.minChapterWords + chapter.maxChapterWords) / 2)
  return `<svg class="chart" viewBox="0 0 ${width} 100" role="img" aria-label="字数：实际 ${formatCount(chapter.wordCount)}，区间 ${formatCount(chapter.minChapterWords)}–${formatCount(chapter.maxChapterWords)}"><rect class="band" x="${scale(chapter.minChapterWords)}" y="26" width="${Math.max(2, scale(chapter.maxChapterWords) - scale(chapter.minChapterWords))}" height="36"/><rect class="bar" x="0" y="36" width="${Math.max(2, scale(chapter.wordCount))}" height="16" rx="2"/><line class="target" x1="${scale(target)}" y1="22" x2="${scale(target)}" y2="66"/><text class="lab" x="${scale((chapter.minChapterWords + chapter.maxChapterWords) / 2)}" y="18" text-anchor="middle">区间 ${formatCount(chapter.minChapterWords)}–${formatCount(chapter.maxChapterWords)}</text><text class="big" x="${Math.min(width - 4, scale(chapter.wordCount) + 8)}" y="49">${formatCount(chapter.wordCount)}</text><line class="axis" x1="0" y1="74" x2="${width}" y2="74"/>${tickMarks}</svg>`
}

function readerShell(model: NovelArchiveModel): string {
  const empty = model.chapters.length === 0
  return `<div class="reader" id="reader" hidden>
  <aside class="drawer" id="drawer"><div class="label">章节</div>${empty ? '<p class="muted">还没有正文。</p>' : '<ol id="drawer-list"></ol>'}</aside>
  <div class="reader-main">
    <div class="reader-tools">
      <button type="button" id="drawer-toggle">目录</button>
      <div class="fonts" role="group" aria-label="字号">${[15, 17, 19, 21].map(size => `<button type="button" data-font="${size}" aria-pressed="${size === 17 ? 'true' : 'false'}">${size}</button>`).join('')}</div>
      <div class="fonts" role="group" aria-label="行距"><button type="button" data-leading="1.7" aria-pressed="false">紧</button><button type="button" data-leading="1.9" aria-pressed="true">适</button><button type="button" data-leading="2.15" aria-pressed="false">松</button></div>
      <button type="button" id="back-archive">返回档案</button>
    </div>
    <article id="reader-article" class="reader-prose">${empty ? '<p class="reader-empty">尚未生成正文。可以切回档案模式，先读已定稿的设定与大纲。</p><button type="button" class="cta-primary" id="empty-back">返回档案模式</button>' : ''}</article>
    <div class="pager"><button type="button" id="prev-chapter">上一章</button><button type="button" id="next-chapter">下一章</button></div>
  </div>
</div>`
}

function relationshipJson(model: NovelArchiveModel): string {
  const nodes: Record<string, { name: string; role: string; state: string }> = {}
  for (const node of model.relationships.nodes) nodes[node.id] = { name: node.name, role: node.role, state: node.state }
  const edges: Record<string, { a: string; b: string; type: string; state: string }> = {}
  for (const edge of model.relationships.edges) edges[edge.id] = { a: edge.a, b: edge.b, type: edge.type, state: edge.state }
  return scriptJson({ nodes, edges })
}

function station(id: string, index: string, label: string, detail: string, empty: boolean): string {
  return `<a class="station${empty ? ' empty' : ''}" href="#${id}"><b><span class="dot"></span>${index} ${label}</b><span>${escapeHtml(detail)}</span></a>`
}

function stat(value: number | string, label: string): string {
  return `<div class="stat"><b class="num">${escapeHtml(String(value))}</b><span>${escapeHtml(label)}</span></div>`
}

function placeholder(text: string): string {
  return `<div class="panel placeholder"><p>${escapeHtml(text)}</p></div>`
}

function fold(title: string, body: string): string {
  return `<details class="sec"><summary>${escapeHtml(title)}</summary><div class="md">${body}</div></details>`
}

function proseBlock(paragraph: string): string {
  const heading = /^【([^】]+)】$/u.exec(paragraph.trim())
  if (heading !== null) return `<h4>${escapeHtml(heading[1] ?? '')}</h4>`
  return `<p>${escapeHtml(paragraph)}</p>`
}

function renderMarkdown(markdown: string): string {
  if (markdown.trim().length === 0) return '<p class="muted">这一维还没有正文。</p>'
  const html: string[] = []
  let list: 'ul' | 'ol' | null = null
  const close = () => {
    if (list !== null) html.push(`</${list}>`)
    list = null
  }
  for (const raw of markdown.replace(/\r\n/gu, '\n').split('\n')) {
    const line = raw.trim()
    if (line.length === 0) { close(); continue }
    const heading = /^(#{1,6})\s+(.+)$/u.exec(line)
    if (heading !== null) {
      close()
      const level = Math.min(6, (heading[1]?.length ?? 1) + 2)
      html.push(`<h${level}>${inline(heading[2] ?? '')}</h${level}>`)
      continue
    }
    if (line === '---' || line === '***') { close(); html.push('<hr>'); continue }
    const unordered = /^[-*]\s+(.+)$/u.exec(line)
    const ordered = /^\d+[.)]\s+(.+)$/u.exec(line)
    if (unordered !== null || ordered !== null) {
      const kind = unordered !== null ? 'ul' : 'ol'
      if (list !== kind) { close(); list = kind; html.push(`<${kind}>`) }
      html.push(`<li>${inline((unordered ?? ordered)?.[1] ?? '')}</li>`)
      continue
    }
    close()
    html.push(`<p>${inline(line)}</p>`)
  }
  close()
  return html.join('')
}

function inline(text: string): string {
  return escapeHtml(text).replace(/`([^`]+)`/gu, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/gu, '<strong>$1</strong>')
}

function chapterSpan(numbers: readonly number[]): string {
  if (numbers.length === 0) return '尚未生成'
  const sorted = [...numbers].sort((left, right) => left - right)
  return sorted.length === 1 ? `第 ${sorted[0]} 章` : `第 ${sorted[0]}–${sorted[sorted.length - 1]} 章`
}

function formatCount(value: number): string {
  return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/gu, ',')
}

function niceCeil(value: number): number {
  const step = value <= 8000 ? 1000 : value <= 20000 ? 2000 : 5000
  return Math.max(step, Math.ceil(value / step) * step)
}

function clip(value: string, max: number): string {
  const chars = [...value]
  return chars.length <= max ? value : `${chars.slice(0, max).join('')}…`
}

function round(value: number): string {
  return String(Math.round(value))
}

function escapeHtml(value: string): string {
  return value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;').replace(/'/gu, '&#39;')
}

function attr(value: string): string {
  return escapeHtml(value)
}

function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</gu, '\\u003c').replace(/>/gu, '\\u003e').replace(/&/gu, '\\u0026').replace(/\u2028/gu, '\\u2028').replace(/\u2029/gu, '\\u2029')
}

function paletteBlock(selector: string, palette: Palette): string {
  return `${selector}{--ground:${palette.ground};--surface:${palette.surface};--surface-2:${palette.surface2};--ink:${palette.ink};--ink-2:${palette.ink2};--ink-3:${palette.ink3};--line:${palette.line};--accent:${palette.accent};--accent-soft:${palette.accentSoft};--accent-ink:${palette.accentInk};--metal:${palette.metal};--metal-soft:${palette.metalSoft};--on-accent:${palette.onAccent};--shadow:${palette.shadow};}`
}

function documentCss(): string {
  const themes = (Object.keys(palettes) as ArchiveTheme[]).flatMap(theme => {
    const pair = palettes[theme]
    const light = theme === DEFAULT_ARCHIVE_PALETTE
      ? [paletteBlock(':root', pair.light), paletteBlock(`:root[data-palette="${theme}"]`, pair.light)]
      : [paletteBlock(`:root[data-palette="${theme}"]`, pair.light)]
    const dark = [paletteBlock(`:root[data-palette="${theme}"][data-theme="dark"]`, pair.dark)]
    if (theme === DEFAULT_ARCHIVE_PALETTE) dark.push(paletteBlock(':root[data-theme="dark"]:not([data-palette])', pair.dark))
    return [...light, ...dark]
  })
  return `${themes.join('')}${systemDark()}${baseCss()}`
}

function systemDark(): string {
  return (Object.keys(palettes) as ArchiveTheme[]).map(theme => {
    const body = paletteBlock('html', palettes[theme].dark).replace(/^html/, '')
    const defaultFallback = theme === DEFAULT_ARCHIVE_PALETTE ? `, :root:not([data-palette]):not([data-theme="light"])` : ''
    return `@media (prefers-color-scheme: dark){:root[data-palette="${theme}"]:not([data-theme="light"])${defaultFallback}${body}}`
  }).join('')
}

function baseCss(): string {
  return `
:root{color-scheme:light}:root[data-theme="dark"]{color-scheme:dark}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){color-scheme:dark}}
*{box-sizing:border-box}[hidden]{display:none!important}html{scroll-behavior:smooth}
body{position:relative;margin:0;background:var(--ground);color:var(--ink);font-family:"Noto Serif SC","Songti SC","STSong","PingFang SC","Microsoft YaHei",serif;font-size:15px;line-height:1.7;padding:0 16px 64px;padding-top:calc(var(--toolbar-h,58px) + 12px);overflow-x:hidden}
.wrap,.reader{position:relative;z-index:1}
.wrap{max-width:1120px;margin:0 auto;padding-bottom:76px}h1,h2,h3,h4{font-family:"Noto Serif SC","Songti SC","STSong","PingFang SC",serif;text-wrap:balance;margin:0}p{margin:0}button,input{font:inherit;color:inherit}
.num{font-variant-numeric:tabular-nums}.muted{color:var(--ink-2)}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ds-backdrop{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;opacity:.96;transition:opacity .4s ease}
:root:not([data-palette="deepseek"]) .ds-backdrop{opacity:.32}
.ds-shader{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:.88;transition:opacity .45s ease}
.ds-bg-svg{position:relative;z-index:1;width:100%;height:100%;display:block}
.ds-aurora{transform-box:fill-box;transform-origin:center;animation:ds-aurora 14s ease-in-out infinite alternate}
.ds-aurora-2{animation-delay:-7s;animation-duration:18s}
.ds-thread{stroke-dasharray:12 18;animation:ds-thread-flow 22s linear infinite}
.ds-thread-2{animation-duration:28s;animation-direction:reverse}
.ds-star{transform-box:fill-box;transform-origin:center;animation:ds-twinkle 4.6s ease-in-out infinite}
.ds-s2{animation-delay:-1.4s;animation-duration:5.8s}.ds-s3{animation-delay:-2.7s;animation-duration:4.1s}.ds-s4{animation-delay:-3.5s;animation-duration:6.2s}
.ds-wave{animation:ds-wave-drift 18s ease-in-out infinite alternate}
.ds-wave-2{animation-delay:-9s;animation-duration:24s}
.toolbar{position:fixed;z-index:20;top:0;left:0;right:0;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:8px 16px;background:color-mix(in srgb,var(--surface) 88%,transparent);border-bottom:1px solid var(--line);backdrop-filter:blur(14px)}
.brand{display:flex;align-items:center;gap:9px;font-size:14px;white-space:nowrap;flex-shrink:0}
.seal{width:30px;height:30px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line));color:var(--accent);background:linear-gradient(135deg,var(--accent-soft),var(--metal-soft));border-radius:50%;padding:0;cursor:pointer;transition:transform .28s cubic-bezier(.22,1,.36,1),box-shadow .28s ease}
.seal:hover{transform:translateY(-1px) scale(1.07);box-shadow:0 4px 14px color-mix(in srgb,var(--accent) 32%,transparent)}
.ds-whale{width:20px;height:20px;display:block;flex:none}.ds-whale-sm{width:18px;height:18px;color:var(--accent)}.ds-whale-xs{width:15px;height:15px;color:var(--accent)}
.ds-pill{font-size:11.5px;letter-spacing:.04em;padding:2px 9px;border-radius:999px;background:var(--accent-soft);color:var(--accent-ink);border:1px solid color-mix(in srgb,var(--accent) 26%,transparent);font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif}
.tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end}
.swatches{display:flex;gap:6px;align-items:center}.swatch{width:18px;height:18px;border-radius:50%;border:1px solid var(--line);padding:0;cursor:pointer;transition:transform .2s ease}
.swatch:hover{transform:scale(1.14)}
.swatch[data-palette="deepseek"]{background:linear-gradient(135deg,#4D6BFE,#38BDF8)}.swatch[data-palette="qing"]{background:#1E6B63}.swatch[data-palette="slate"]{background:#275477}.swatch[data-palette="vermilion"]{background:#9C3D35}.swatch[data-palette="amber"]{background:#8F5A2B}
.swatch[aria-pressed="true"]{outline:2px solid var(--metal);outline-offset:2px}
.toolbar button:not(.seal):not(.swatch),.pager button,.filters button,.compare,.collapse,.reader-tools button{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:4px 12px;cursor:pointer;transition:border-color .2s ease,background-color .2s ease,transform .2s ease}
.toolbar button:not(.swatch):not(.seal)[aria-pressed="true"],.filters button[aria-pressed="true"],.fonts button[aria-pressed="true"],.reader-tools button[aria-pressed="true"]{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.toolbar button:not(.seal):not(.swatch):hover,.reader-tools button:hover,.pager button:hover{border-color:var(--accent)}
.search{display:flex;align-items:center;gap:6px;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:2px 8px}
.search:focus-within{outline:2px solid var(--accent);outline-offset:2px}
.search input{border:0;background:transparent;min-width:12rem;padding:4px;outline:none}
.search output{font-size:12px;color:var(--ink-3)}
.progress{position:absolute;left:0;right:0;bottom:0;height:3px;pointer-events:none;background:transparent}.progress span{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--accent),var(--metal))}
.bookhead.ds-hero{position:relative;padding:28px 30px 24px;border-radius:20px;background:linear-gradient(155deg,color-mix(in srgb,var(--surface) 92%,var(--accent-soft)),color-mix(in srgb,var(--surface) 84%,transparent));border:1px solid color-mix(in srgb,var(--accent) 26%,var(--line));box-shadow:var(--shadow),inset 0 1px 0 color-mix(in srgb,#FFFFFF 24%,transparent);backdrop-filter:blur(16px);overflow:hidden;transform-style:preserve-3d;transition:transform .25s cubic-bezier(.22,1,.36,1),border-color .25s ease}
.bookhead.ds-hero::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:linear-gradient(90deg,var(--accent),var(--metal),var(--accent));opacity:.9}
.bookhead.ds-hero::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(520px circle at var(--mx,76%) var(--my,22%),color-mix(in srgb,var(--metal) 16%,transparent),transparent 62%);opacity:0;transition:opacity .35s ease}
.bookhead.ds-hero:hover::after{opacity:1}
.bookhead-grid{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:20px;align-items:center}
.bookhead-copy{min-width:0;position:relative;z-index:2}
.eyebrow,.label{font-size:12.5px;letter-spacing:.06em;color:var(--ink-3)}
.eyebrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}
.ds-eyebrow-badge{display:inline-flex;align-items:center;gap:6px;padding:2px 10px 2px 7px;border-radius:999px;background:var(--accent-soft);color:var(--accent-ink);font-weight:600;font-size:12px;letter-spacing:.02em;font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif}
.eyebrow-sep{opacity:.5}
.book{font-family:"Songti SC","STSong","Noto Serif SC",serif;font-weight:700;font-size:clamp(38px,5.8vw,62px);line-height:1.1;margin-top:10px;background:linear-gradient(115deg,var(--accent-ink) 0%,var(--accent) 55%,var(--metal) 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
.synopsis{max-width:62ch;margin-top:12px;color:var(--ink-2)}
.hero-ctas{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:18px;font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif}
.cta-primary,.cta-ghost{position:relative;display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 18px;border-radius:999px;font-size:13.5px;font-weight:600;text-decoration:none;cursor:pointer;overflow:hidden;transition:transform .22s cubic-bezier(.22,1,.36,1),box-shadow .22s ease,border-color .22s ease,background-color .22s ease}
.cta-primary{border:1px solid color-mix(in srgb,var(--metal) 45%,var(--accent));background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 72%,var(--metal)));color:var(--on-accent);box-shadow:0 8px 22px color-mix(in srgb,var(--accent) 32%,transparent),inset 0 1px 0 rgba(255,255,255,.32)}
.cta-primary::after{content:"";position:absolute;inset:0;transform:translateX(-110%) skewX(-18deg);background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);transition:transform .6s cubic-bezier(.22,1,.36,1)}
.cta-primary:hover{transform:translateY(-2px);box-shadow:0 12px 28px color-mix(in srgb,var(--accent) 44%,transparent)}
.cta-primary:hover::after{transform:translateX(120%) skewX(-18deg)}
.cta-primary:active,.cta-ghost:active{transform:translateY(0) scale(.97)}
.cta-arrow,.cta-sub{display:inline-block;transition:transform .22s cubic-bezier(.22,1,.36,1)}
.cta-primary:hover .cta-arrow{transform:translateX(4px)}
.cta-ghost{border:1px solid color-mix(in srgb,var(--accent) 26%,var(--line));background:color-mix(in srgb,var(--surface) 78%,var(--accent-soft));color:var(--accent-ink);backdrop-filter:blur(8px)}
.cta-ghost:hover{transform:translateY(-2px);border-color:var(--accent);background:var(--accent-soft)}
.cta-ghost:hover .cta-sub{transform:translate(2px,-2px)}
.ds-hero-scene{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border:0;background:transparent;padding:0;cursor:pointer;text-align:center;color:inherit;transition:transform .28s cubic-bezier(.22,1,.36,1)}
.ds-hero-scene:hover .ds-whisper{opacity:1;border-color:var(--accent);color:var(--accent-ink)}
.ds-stage-svg{width:100%;max-width:290px;height:auto;display:block;overflow:visible;filter:drop-shadow(0 12px 24px color-mix(in srgb,var(--accent) 24%,transparent));will-change:transform;transition:transform .22s ease-out}
.ds-whale-actor{transform-box:fill-box;transform-origin:center;animation:ds-whale-float 4.8s ease-in-out infinite}
.ds-whale-tail{transform-box:fill-box;transform-origin:8% 62%;animation:ds-tail-sway 2.8s ease-in-out infinite}
.ds-fin-ear-l{transform-box:fill-box;transform-origin:95% 45%;animation:ds-ear-l 4.4s ease-in-out infinite}
.ds-fin-ear-r{transform-box:fill-box;transform-origin:5% 45%;animation:ds-ear-r 4.4s ease-in-out infinite}
.ds-ahoge{transform-box:fill-box;transform-origin:18% 95%;animation:ds-ahoge-sway 3.2s ease-in-out infinite}
.ds-eyes{transform-box:fill-box;transform-origin:center;animation:ds-blink 5.4s ease-in-out infinite}
.ds-quill{transform-box:fill-box;transform-origin:center;animation:ds-quill-bob 3.6s ease-in-out infinite}
.ds-orbit-1{stroke-dasharray:8 10;animation:ds-orbit-flow 16s linear infinite}
.ds-orbit-2{stroke-dasharray:4 9;animation:ds-orbit-flow 20s linear infinite reverse}
.ds-bubble{transform-box:fill-box;transform-origin:center;animation:ds-spark-rise 3.6s ease-in-out infinite}
.ds-b2{animation-delay:-1.2s;animation-duration:4.1s}.ds-b3{animation-delay:-2s;animation-duration:3.4s}.ds-b4{animation-delay:-.7s;animation-duration:4.4s}
.ds-cnode{animation:ds-twinkle 3.8s ease-in-out infinite}
.ds-ripple{opacity:0;transform-box:fill-box;transform-origin:center}
.ds-hero-scene.is-leaping .ds-whale-actor{animation:ds-whale-leap .85s cubic-bezier(.22,1,.36,1)}
.ds-hero-scene.is-leaping .ds-ripple{animation:ds-ripple-out .85s ease-out}
.ds-whisper{display:inline-flex;align-items:center;justify-content:center;height:28px;font-size:12px;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 14px;border-radius:999px;background:color-mix(in srgb,var(--surface) 88%,var(--accent-soft));border:1px solid color-mix(in srgb,var(--accent) 25%,var(--line));color:var(--ink-2);max-width:280px;font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif;transition:border-color .2s ease,color .2s ease,transform .2s ease}
.stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-top:20px;padding-top:16px;border-top:1px solid var(--line)}
.stat{padding:11px 14px;border-radius:12px;background:color-mix(in srgb,var(--surface-2) 68%,transparent);border:1px solid color-mix(in srgb,var(--line) 80%,transparent);transition:transform .22s cubic-bezier(.22,1,.36,1),border-color .22s ease,background-color .22s ease}
.stat:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--accent) 45%,var(--line));background:color-mix(in srgb,var(--accent-soft) 55%,var(--surface))}
.stat b{display:block;font-size:23px;line-height:1.2;color:var(--ink)}.stat span{font-size:12px;color:var(--ink-3)}
.pipeline{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin-top:14px;background:color-mix(in srgb,var(--surface) 88%,transparent);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.station{position:relative;display:flex;flex-direction:column;gap:2px;padding:13px 16px;border-right:1px solid var(--line);text-decoration:none;color:inherit;transition:background-color .2s ease,transform .2s ease}
.station:last-child{border-right:0}.station:hover{background:var(--accent-soft)}.station b{font-size:16px;display:flex;align-items:center;gap:8px}.station span{font-size:12.5px;color:var(--ink-2)}
.dot{width:9px;height:9px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px var(--accent-soft);flex:none}.station.empty .dot{background:transparent;box-shadow:inset 0 0 0 1.5px var(--ink-3)}
.meridian{position:relative;margin-top:44px;padding-left:58px}.meridian::before{content:"";position:absolute;left:21px;top:8px;bottom:8px;width:2px;background:var(--line);opacity:.7;border-radius:2px}
.meridian-fill{position:absolute;left:21px;top:8px;bottom:8px;width:2px;background:linear-gradient(180deg,var(--accent),var(--metal));border-radius:2px;transform-origin:top center;transform:scaleY(0);box-shadow:0 0 12px color-mix(in srgb,var(--metal) 65%,transparent);pointer-events:none}
.stage{position:relative;padding-bottom:56px}.stage:last-child{padding-bottom:0}
#settings,#outline,#chapter-outlines,#bodies,#rel-panel,.stage,.chapter,[id^="outline-"]{scroll-margin-top:calc(var(--toolbar-h,58px) + 20px)}
.node{position:absolute;left:-58px;top:0;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--surface);border:2px solid var(--accent);font-weight:700;font-size:19px;color:var(--accent-ink);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent-soft) 75%,transparent);transition:transform .3s cubic-bezier(.22,1,.36,1),box-shadow .3s ease,background-color .3s ease,color .3s ease}
.stage.is-active .node{background:var(--accent);color:var(--on-accent);transform:scale(1.06);box-shadow:0 0 0 6px var(--accent-soft),0 6px 20px color-mix(in srgb,var(--accent) 42%,transparent)}
.stage-head h2{font-size:26px}.flow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 4px;margin:10px 0 18px}
.flow .step{font-size:13px;padding:3px 11px;border-radius:999px;background:var(--accent-soft);color:var(--accent-ink)}.flow .arrow{color:var(--ink-3)}
.panel{background:color-mix(in srgb,var(--surface) 92%,transparent);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-top:16px;backdrop-filter:blur(10px);box-shadow:0 4px 18px color-mix(in srgb,var(--accent) 6%,transparent);transition:border-color .25s ease,transform .45s cubic-bezier(.22,1,.36,1),opacity .45s ease}.panel:hover{border-color:color-mix(in srgb,var(--accent) 32%,var(--line))}.panel h3{font-size:17px}
.panel.is-reveal{opacity:0;transform:translateY(16px)}.panel.is-reveal.is-in{opacity:1;transform:translateY(0)}
.ds-top-btn{position:fixed;z-index:22;right:20px;bottom:22px;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 34%,var(--line));background:color-mix(in srgb,var(--surface) 88%,var(--accent-soft));color:var(--accent-ink);font-size:12.5px;font-weight:600;font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif;backdrop-filter:blur(12px);box-shadow:var(--shadow);cursor:pointer;transition:transform .22s cubic-bezier(.22,1,.36,1),border-color .2s ease}
.ds-top-btn:hover{transform:translateY(-2px);border-color:var(--accent)}
.grid{display:grid;gap:16px}.g2{grid-template-columns:repeat(2,minmax(0,1fr))}.lead{max-width:70ch}
.md{font-size:14px;line-height:1.75}.md h3,.md h4,.md h5,.md h6{color:var(--accent-ink);margin:14px 0 6px}.md p{margin:6px 0}.md ul,.md ol{margin:6px 0;padding-left:1.4em}.md li{margin:3px 0}
.explorer{display:grid;grid-template-columns:250px minmax(0,1fr);gap:0;padding:0;overflow:hidden}
.dimlist{display:flex;flex-direction:column;gap:2px;padding:10px;background:var(--surface-2);border-right:1px solid var(--line);max-height:640px;overflow:auto}
.dimsep{height:1px;background:var(--line);margin:6px 8px}.grouplabel{font-size:11px;letter-spacing:.12em;color:var(--ink-3);padding:8px 10px 2px}.dimbtn{display:flex;align-items:baseline;gap:8px;text-align:left;background:transparent;border:0;border-radius:7px;padding:6px 10px;font-size:13.5px;cursor:pointer;color:var(--ink-2)}
.dimbtn code,.panehead code,.otype{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--metal)}.dimbtn[aria-selected="true"]{background:var(--surface);color:var(--ink);box-shadow:inset 3px 0 0 var(--accent)}
.dimpanes{padding:18px 22px;min-height:280px;max-height:640px;overflow:auto}.panehead{display:flex;align-items:baseline;gap:10px}.panehead h3{font-size:20px}
.deps{font-size:12.5px;color:var(--ink-3);margin-top:6px;display:flex;gap:4px;flex-wrap:wrap}.deplink{border:1px solid var(--line);background:var(--surface-2);border-radius:5px;padding:0 7px;cursor:pointer}
.facts{margin:12px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;font-size:13px}.facts li{display:flex;gap:8px}
.relhead,.compare-row,.filters{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.rel{display:block;width:100%;min-width:0;height:auto}.scroll{overflow-x:auto}
.rel .edge{stroke:var(--line);stroke-width:2;fill:none;transition:stroke .2s ease,opacity .2s ease}.rel .hit{stroke:transparent;stroke-width:18;fill:none;cursor:pointer}.rel .elabel{font-size:12.5px;fill:var(--ink-2);paint-order:stroke;stroke:var(--surface);stroke-width:5px;cursor:pointer}
.rel .person{cursor:pointer}.rel .nbox{fill:var(--surface-2);stroke:var(--line);transition:stroke .2s ease,filter .2s ease}.rel .nbox.hero{fill:var(--accent);stroke:var(--accent)}.rel .nname{font-size:16px;font-weight:700;fill:var(--ink)}.rel .nname.hero,.rel .nrole.hero{fill:var(--on-accent)}.rel .nrole{font-size:12px;fill:var(--ink-2)}
.rel .person:hover .nbox,.rel .person.on .nbox{stroke:var(--metal);stroke-width:2.5;filter:drop-shadow(0 4px 10px color-mix(in srgb,var(--accent) 26%,transparent))}.rel.dim .edge:not(.lit),.rel.dim .elabel:not(.lit){opacity:.28}.rel.dim .person:not(.on) .nname,.rel.dim .person:not(.on) .nrole{opacity:.45}.rel.dim .person:not(.on) .nbox{stroke:var(--line);opacity:1}.rel .edge.lit{stroke:var(--accent);stroke-width:3;stroke-dasharray:8 5;animation:ds-edge-flow 1.4s linear infinite}.rel .elabel.lit{fill:var(--accent-ink);font-weight:700}
.tip{position:absolute;z-index:5;max-width:340px;background:var(--surface);border:1px solid var(--line);border-radius:10px;box-shadow:var(--shadow);padding:12px 14px;font-size:13px}.relwrap{position:relative}.tip b{display:block;font-size:15px}.tip span{display:inline-block;color:var(--metal);margin:2px 0 6px}.tip p{color:var(--ink-2)}
.segbar{display:flex;gap:3px;margin-top:4px}.seg{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0;border:0;border-radius:6px;padding:10px;background:var(--surface-2);cursor:pointer;text-align:left}
.seg:nth-child(even){background:var(--accent-soft)}.seg[aria-pressed="true"]{background:var(--accent);color:var(--on-accent)}.seg .part{font-weight:700}.partpane h4{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.partpane ul,.plain{margin:8px 0 0;padding-left:1.2em}.big-num{font-size:22px}
.arcs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.arcitem{border-top:2px solid var(--accent);padding-top:8px}.arcitem b{display:block;margin-bottom:2px}
table{border-collapse:collapse;width:100%;font-size:13.5px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--ink-3);font-size:12px}
.obl{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}.obl li{display:flex;gap:8px;align-items:baseline}
.pill{flex:none;font-size:11px;line-height:1.6;padding:0 8px;border-radius:999px}.pill.open,.pill.plant{background:var(--metal-soft);color:var(--metal)}.pill.satisfied,.pill.advance{background:var(--accent-soft);color:var(--accent-ink)}.pill.payoff{background:var(--surface-2);color:var(--ink-2)}
.stylecards,.pgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.stylecard,.pcard,.kcard{background:var(--surface-2);border-radius:8px;padding:10px 12px}.stylecard b,.pcard b,.kcard b{display:block}.prole{font-size:11.5px;color:var(--metal);margin-left:8px}
details.sec{margin-top:10px}details>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;font-weight:600}details>summary::-webkit-details-marker{display:none}
details>summary::before{content:"";width:7px;height:7px;border-right:2px solid var(--ink-3);border-bottom:2px solid var(--ink-3);transform:rotate(-45deg);flex:none}details[open]>summary::before{transform:rotate(45deg)}
.chtabs{display:flex;gap:4px;border-bottom:1px solid var(--line);overflow:auto}.chtab{border:0;background:transparent;padding:10px 14px;color:var(--ink-2);cursor:pointer;border-bottom:3px solid transparent}.chtab[aria-selected="true"]{color:var(--accent-ink);border-bottom-color:var(--accent);font-weight:700}
.chart{width:100%;height:auto}.chart .band{fill:var(--accent-soft)}.chart .bar{fill:var(--accent)}.chart .target{stroke:var(--metal);stroke-width:2;stroke-dasharray:4 3}.chart .axis{stroke:var(--line)}.chart .tick,.chart .lab{font-size:11px;fill:var(--ink-3)}.chart .big{font-size:13px;font-weight:700;fill:var(--ink)}
.dx{padding:20px 22px;scroll-margin-top:calc(var(--toolbar-h,58px) + 16px)}
.dx-head{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;justify-content:space-between}
.dx-head-copy{min-width:0;flex:1 1 320px}
.dx-chip{display:inline-flex;align-items:center;gap:6px;font-size:11px;letter-spacing:.06em;padding:2px 9px;border-radius:999px;background:var(--accent-soft);color:var(--accent-ink);border:1px solid color-mix(in srgb,var(--accent) 26%,transparent);font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif}
.dx-head h3{font-size:20px;margin-top:7px}
.dx-head p{font-size:12.5px;margin-top:4px;max-width:62ch}
.dx-head p.dx-golden-line{margin-top:8px;color:var(--ink-2)}.dx-golden-line b{color:var(--accent-ink)}
.dx-overall{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:1px;min-width:118px;padding:9px 14px;border-radius:12px;border:1px solid var(--line);background:var(--surface-2);transition:border-color .2s ease,transform .22s cubic-bezier(.22,1,.36,1)}
.dx-overall:hover{transform:translateY(-2px)}
.dx-overall span{font-size:11px;letter-spacing:.08em;color:var(--ink-3)}
.dx-overall b{font-size:22px;line-height:1.2}
.dx-overall small{font-size:10.5px;color:var(--ink-3)}
.dx-good{border-color:color-mix(in srgb,var(--accent) 34%,var(--line));background:color-mix(in srgb,var(--accent-soft) 62%,var(--surface))}
.dx-good b,.dx-good .dx-grade{color:var(--accent-ink)}
.dx-ok{border-color:color-mix(in srgb,var(--metal) 32%,var(--line));background:color-mix(in srgb,var(--metal-soft) 58%,var(--surface))}
.dx-ok b,.dx-ok .dx-grade{color:var(--metal)}
.dx-warn .dx-grade{color:var(--ink-2)}
.dx-golden{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:16px}
.dx-dim{display:flex;flex-direction:column;gap:7px;padding:12px 14px;border-radius:12px;background:color-mix(in srgb,var(--surface-2) 72%,transparent);border:1px solid color-mix(in srgb,var(--line) 80%,transparent);transition:transform .22s cubic-bezier(.22,1,.36,1),border-color .2s ease}
.dx-dim:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--accent) 34%,var(--line))}
.dx-dim-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px}
.dx-grade{font-size:10.5px;line-height:1.7;padding:0 7px;border-radius:999px;border:1px solid color-mix(in srgb,currentColor 28%,transparent);font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif}
.dx-grade.dx-good{color:var(--accent-ink);background:var(--accent-soft)}
.dx-grade.dx-ok{color:var(--metal);background:var(--metal-soft)}
.dx-grade.dx-warn{color:var(--ink-2);background:var(--surface-2)}
.dx-meter{height:6px;border-radius:999px;background:color-mix(in srgb,var(--line) 68%,transparent);overflow:hidden}
.dx-meter span{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--metal))}
.dx-dim-score{display:flex;align-items:baseline;gap:3px}.dx-dim-score b{font-size:18px;line-height:1}.dx-dim-score span{font-size:10.5px;color:var(--ink-3)}
.dx-dim p{font-size:11.5px;line-height:1.6;color:var(--ink-2)}
.dx-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:14px}
.dx-metric{display:flex;flex-direction:column;gap:1px;padding:9px 11px;border-radius:10px;background:color-mix(in srgb,var(--surface-2) 66%,transparent);border:1px solid color-mix(in srgb,var(--line) 74%,transparent)}
.dx-metric span{font-size:11px;color:var(--ink-3)}.dx-metric b{font-size:17px;line-height:1.3}.dx-metric small{font-size:10px;line-height:1.4;color:var(--ink-3)}
.dx-suggest{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.dx-list{margin:8px 0 0;padding-left:1.4em;display:grid;gap:6px;font-size:13.5px;line-height:1.7}
.dx-list li::marker{color:var(--accent);font-weight:700}
.dx-details{margin-top:14px;border-top:1px solid var(--line);padding-top:10px}
.dx-details>summary{font-size:12.5px;color:var(--ink-2)}
.dx-scroll{overflow:auto;max-height:340px;margin-top:10px;border:1px solid var(--line);border-radius:10px}
.dx-table{font-size:12.5px}.dx-table th{position:sticky;top:0;background:var(--surface-2);z-index:1}
.dx-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:baseline}
.dx-dot.dx-good{background:var(--accent)}.dx-dot.dx-ok{background:var(--metal)}.dx-dot.dx-warn{background:var(--ink-3)}
.pitch-panel{display:grid;gap:14px;position:relative;overflow:hidden;scroll-margin-top:calc(var(--toolbar-h,58px) + 16px)}
.pitch-panel::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:linear-gradient(90deg,var(--accent),var(--metal))}
.pitch-block,.pitch-genes,.pitch-lock,.pitch-col{min-width:0}
.pitch-block{display:grid;gap:8px}
.pitch-titles,.pitch-pills{display:flex;flex-wrap:wrap;gap:8px;min-width:0}
.pitch-title,.pitch-pill,.pitch-style{max-width:100%;overflow-wrap:anywhere}
.pitch-title{display:inline-flex;align-items:center;padding:6px 12px;border-radius:999px;background:color-mix(in srgb,var(--accent-soft) 78%,var(--surface));color:var(--accent-ink);border:1px solid color-mix(in srgb,var(--accent) 28%,var(--line));font-weight:650;line-height:1.45}
.pitch-hook{margin:0;padding:12px 16px;border-left:3px solid var(--accent);border-radius:0 12px 12px 0;background:color-mix(in srgb,var(--accent-soft) 62%,var(--surface));color:var(--ink);font-size:17px;line-height:1.65;font-weight:650;overflow-wrap:anywhere}
.pitch-genes{display:grid;gap:8px;padding:12px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line)}
.pitch-pill{display:inline-flex;align-items:center;padding:2px 10px;border-radius:999px;font-size:12px;line-height:1.6;background:var(--accent-soft);color:var(--accent-ink);border:1px solid color-mix(in srgb,var(--accent) 22%,transparent)}
.pitch-pill.keyword{background:var(--metal-soft);color:var(--metal);border-color:color-mix(in srgb,var(--metal) 28%,transparent)}
.pitch-ultimate{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:baseline;margin:0;padding:8px 12px;border-left:3px solid var(--metal);border-radius:0 10px 10px 0;background:color-mix(in srgb,var(--metal-soft) 58%,var(--surface));color:var(--ink);font-size:14.5px;line-height:1.65;font-weight:650;overflow-wrap:anywhere}
.pitch-ultimate-k{flex:none;font-size:11.5px;letter-spacing:.04em;color:var(--accent-ink);background:var(--accent-soft);border-radius:999px;padding:1px 8px}
.pitch-lock{padding:12px 14px;border-radius:12px;background:color-mix(in srgb,var(--metal-soft) 42%,var(--surface));border:1px solid color-mix(in srgb,var(--metal) 28%,var(--line))}
.pitch-lock p,.pitch-col li,.pitch-opening p{overflow-wrap:anywhere}
.pitch-lock p{margin-top:6px;color:var(--ink)}
.pitch-duo{min-width:0}
.pitch-col{background:var(--surface-2);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.pitch-col ol{margin:8px 0 0;padding-left:1.2em;display:grid;gap:6px}
.pitch-duo>.pitch-col:only-child{grid-column:1 / -1}
.pitch-openings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;min-width:0}
.pitch-opening{display:flex;flex-direction:column;gap:8px;min-width:0;padding:12px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line);border-top:3px solid var(--accent)}
.pitch-opening:nth-child(3n+2){border-top-color:var(--metal)}
.pitch-opening:nth-child(3n+3){border-top-color:color-mix(in srgb,var(--accent) 50%,var(--metal))}
.pitch-style{align-self:flex-start;font-size:11.5px;line-height:1.6;padding:1px 8px;border-radius:999px;background:var(--accent);color:var(--on-accent);font-weight:650}
.pitch-opening p{margin:0;color:var(--ink);font-size:13.5px;line-height:1.7}
.outline-pop{margin-top:12px;padding:12px;border-left:3px solid var(--accent);background:var(--accent-soft);border-radius:8px}.pop-link{display:inline-block;margin-top:8px;color:var(--accent-ink);font-size:13px}
details.fulltext{margin-top:16px;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:14px 18px}.prose{font-size:16px;line-height:1.95;max-width:40em;margin:14px auto 0}.prose p{margin:0 0 .9em;text-indent:2em}.prose h4{font-size:16px;color:var(--accent-ink);margin:1.4em 0 .8em;text-align:center;letter-spacing:.2em}
.collapse{display:block;margin:18px auto 4px}.avoid-label{margin-top:14px}
.is-miss{display:none!important}mark.hit{background:var(--metal-soft);color:inherit;padding:0 .12em;border-radius:3px}
footer.ds-footer{margin-top:48px;padding-top:18px;border-top:1px solid var(--line);font-size:12.5px;color:var(--ink-3);display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between}
.ds-footer-brand{display:inline-flex;align-items:center;gap:8px;color:var(--ink-2);font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC",sans-serif}
html[data-mode="read"] .wrap{display:none}html[data-mode="read"] .reader{display:grid}
.reader{display:none;grid-template-columns:220px minmax(0,1fr);gap:28px;max-width:1080px;margin:0 auto;min-height:70vh}
.drawer{position:sticky;top:calc(var(--toolbar-h,58px) + 20px);align-self:start;max-height:calc(100vh - 96px);overflow:auto;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:12px}
.drawer ol{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:4px}.drawer button{width:100%;text-align:left;border:0;background:transparent;border-radius:7px;padding:6px 8px;cursor:pointer}
.drawer button[aria-current="true"]{background:var(--accent-soft);color:var(--accent-ink)}
.reader-main{min-width:0}.reader-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 auto 18px;max-width:740px;width:100%}.fonts{display:flex;gap:4px}
.reader-prose{font-size:var(--read-size,17px);line-height:var(--read-leading,1.9);max-width:740px;width:100%;margin:0 auto;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:32px 40px}.reader-prose .prose{font-size:inherit;line-height:inherit;max-width:none;margin:20px 0 0}.reader-prose p{margin:0 0 .95em;text-indent:2em}.reader-prose h2,.reader-prose h4{text-align:center;letter-spacing:.18em;color:var(--accent-ink)}
.reader-empty{text-indent:0!important;color:var(--ink-2)}#empty-back{margin-top:16px}.pager{display:flex;justify-content:space-between;gap:12px;margin:28px auto 0;max-width:740px;width:100%;padding-bottom:64px}
html[data-mode="read"] .progress{display:block}
@keyframes ds-aurora{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(-28px,18px,0) scale(1.12)}}
@keyframes ds-thread-flow{from{stroke-dashoffset:0}to{stroke-dashoffset:-360}}
@keyframes ds-twinkle{0%,100%{opacity:.28;transform:scale(.85)}50%{opacity:.95;transform:scale(1.18)}}
@keyframes ds-wave-drift{0%{transform:translateX(0)}100%{transform:translateX(56px)}}
@keyframes ds-whale-float{0%,100%{transform:translateY(0) rotate(-1.2deg)}50%{transform:translateY(-9px) rotate(1.6deg)}}
@keyframes ds-whale-leap{0%{transform:translateY(0) rotate(0) scale(1)}35%{transform:translateY(-22px) rotate(-11deg) scale(1.06)}70%{transform:translateY(4px) rotate(5deg) scale(.98)}100%{transform:translateY(0) rotate(0) scale(1)}}
@keyframes ds-tail-sway{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(7deg)}}
@keyframes ds-ear-l{0%,100%{transform:rotate(0)}50%{transform:rotate(-4deg)}}
@keyframes ds-ear-r{0%,100%{transform:rotate(0)}50%{transform:rotate(4deg)}}
@keyframes ds-ahoge-sway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(6deg)}}
@keyframes ds-blink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.08)}}
@keyframes ds-quill-bob{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-6px) rotate(4deg)}}
@keyframes ds-orbit-flow{from{stroke-dashoffset:0}to{stroke-dashoffset:-180}}
@keyframes ds-spark-rise{0%,100%{opacity:.25;transform:translateY(5px) scale(.85)}50%{opacity:1;transform:translateY(-7px) scale(1.15)}}
@keyframes ds-ripple-out{0%{opacity:.78;transform:scale(.7)}100%{opacity:0;transform:scale(2.8)}}
@keyframes ds-edge-flow{from{stroke-dashoffset:0}to{stroke-dashoffset:-26}}
@media (max-width:860px){.dx-golden{grid-template-columns:repeat(2,minmax(0,1fr))}.dx-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.bookhead-grid{grid-template-columns:1fr}.stats{grid-template-columns:repeat(3,minmax(0,1fr))}.ds-hero-scene{margin-top:4px}.ds-stage-svg{max-width:240px}.explorer{grid-template-columns:1fr}.dimlist{flex-direction:row;flex-wrap:wrap;max-height:200px;overflow:auto;border-right:0;border-bottom:1px solid var(--line)}.dimsep{display:none}.arcs,.stylecards,.g2,.pgrid,.pitch-openings{grid-template-columns:1fr}.segbar{flex-direction:column}.reader{grid-template-columns:1fr}.drawer{position:static;max-height:none}.drawer.is-collapsed{display:none}}
@media (max-width:720px){:root{--toolbar-h:144px}.dx{padding:16px 14px}.dx-golden,.dx-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dx-head{flex-direction:column}.dx-overall{align-items:flex-start}.toolbar{flex-wrap:wrap;gap:6px 8px;padding:8px 12px}.ds-pill{display:none}.tools{width:100%;justify-content:flex-start}.search{flex:1 1 100%;min-width:0}.search input{min-width:0;width:100%}.bookhead.ds-hero{padding:20px 18px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.pipeline{grid-template-columns:1fr 1fr}.station:nth-child(2){border-right:0}.meridian{padding-left:40px}.meridian::before,.meridian-fill{left:14px}.node{left:-40px;width:30px;height:30px;font-size:14px}.book{font-size:38px}.reader-prose{padding:20px 18px}.rel{width:100%;min-width:0}.ds-top-btn{height:32px;padding:0 10px;font-size:12px;right:12px;bottom:12px}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation:none!important;transition:none!important}.panel.is-reveal{opacity:1!important;transform:none!important}}
`
}

function clientScript(): string {
  return `(() => {
  const root = document.documentElement;
  const load = (key) => { try { return localStorage.getItem(key); } catch (error) { return null; } };
  const store = (key, value) => { try { localStorage.setItem(key, value); } catch (error) { return; } };
  const palette = load('story-archive-palette');
  if (palette === 'deepseek' || palette === 'qing' || palette === 'slate' || palette === 'vermilion' || palette === 'amber') root.dataset.palette = palette;
  const theme = load('story-archive-theme');
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  const savedMode = load('story-archive-mode');
  const search = document.getElementById('search');
  const hitCount = document.getElementById('hit-count');
  const clearButton = document.getElementById('search-clear');
  const themeButton = document.getElementById('theme-toggle');
  const modeButton = document.getElementById('mode-toggle');
  const archive = document.getElementById('archive-root');
  const reader = document.getElementById('reader');
  const article = document.getElementById('reader-article');
  const drawer = document.getElementById('drawer');
  const progress = document.getElementById('progress');
  const progressBar = document.getElementById('progress-bar');
  const toolbarEl = document.querySelector('.toolbar');
  const syncToolbarOffset = () => {
    const height = toolbarEl ? toolbarEl.getBoundingClientRect().height : 0;
    if (height > 0) root.style.setProperty('--toolbar-h', Math.ceil(height) + 'px');
  };
  syncToolbarOffset();
  window.addEventListener('resize', syncToolbarOffset, { passive: true });
  if (toolbarEl && typeof ResizeObserver === 'function') {
    const toolbarObserver = new ResizeObserver(syncToolbarOffset);
    toolbarObserver.observe(toolbarEl);
  }
  const syncTheme = () => {
    const dark = root.dataset.theme === 'dark' || (root.dataset.theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (themeButton) {
      themeButton.textContent = dark ? '日间' : '夜间';
      themeButton.setAttribute('aria-pressed', dark ? 'true' : 'false');
    }
  };
  const setPalette = (name) => {
    root.dataset.palette = name;
    store('story-archive-palette', name);
    document.querySelectorAll('.swatch').forEach((button) => button.setAttribute('aria-pressed', button.dataset.palette === name ? 'true' : 'false'));
  };
  document.querySelectorAll('.swatch').forEach((button) => button.addEventListener('click', () => setPalette(button.dataset.palette)));
  if (palette) setPalette(root.dataset.palette);
  themeButton && themeButton.addEventListener('click', () => {
    const dark = root.dataset.theme === 'dark' || (root.dataset.theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.theme = dark ? 'light' : 'dark';
    store('story-archive-theme', root.dataset.theme);
    syncTheme();
  });
  syncTheme();
  const chapters = [...document.querySelectorAll('.chpanel')];
  let chapterIndex = Math.max(0, chapters.findIndex((panel) => panel.dataset.chapter === load('story-archive-chapter')));
  const chapterLabel = (panel) => {
    const num = panel.dataset.chapter || '';
    const title = panel.dataset.title || '';
    if (!num) return title;
    if (title.indexOf('第') === 0) return title;
    return '第' + num + '章 ' + title;
  };
  const showChapter = (index) => {
    if (chapters.length === 0 || article === null) return;
    chapterIndex = (index + chapters.length) % chapters.length;
    const panel = chapters[chapterIndex];
    const prose = panel.querySelector('.prose');
    article.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = chapterLabel(panel);
    article.append(title);
    if (prose) article.append(prose.cloneNode(true));
    store('story-archive-chapter', panel.dataset.chapter || '');
    document.querySelectorAll('#drawer-list button').forEach((button, at) => button.setAttribute('aria-current', at === chapterIndex ? 'true' : 'false'));
    const prev = document.getElementById('prev-chapter');
    const next = document.getElementById('next-chapter');
    if (prev) prev.disabled = chapterIndex === 0;
    if (next) next.disabled = chapterIndex === chapters.length - 1;
    article.scrollIntoView({ block: 'start' });
  };
  const drawerList = document.getElementById('drawer-list');
  if (drawerList) chapters.forEach((panel, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = chapterLabel(panel);
    button.addEventListener('click', () => showChapter(index));
    item.append(button);
    drawerList.append(item);
  });
  const setMode = (mode) => {
    root.dataset.mode = mode;
    store('story-archive-mode', mode);
    if (reader) reader.hidden = mode !== 'read';
    if (progress) progress.hidden = mode !== 'read';
    if (modeButton) {
      modeButton.textContent = mode === 'read' ? '档案模式' : '沉浸阅读';
      modeButton.setAttribute('aria-pressed', mode === 'read' ? 'true' : 'false');
    }
    if (mode === 'read') showChapter(chapterIndex);
  };
  modeButton && modeButton.addEventListener('click', () => setMode(root.dataset.mode === 'read' ? 'archive' : 'read'));
  document.getElementById('back-archive') && document.getElementById('back-archive').addEventListener('click', () => setMode('archive'));
  document.getElementById('empty-back') && document.getElementById('empty-back').addEventListener('click', () => setMode('archive'));
  document.getElementById('drawer-toggle') && document.getElementById('drawer-toggle').addEventListener('click', () => drawer && drawer.classList.toggle('is-collapsed'));
  document.getElementById('prev-chapter') && document.getElementById('prev-chapter').addEventListener('click', () => showChapter(chapterIndex - 1));
  document.getElementById('next-chapter') && document.getElementById('next-chapter').addEventListener('click', () => showChapter(chapterIndex + 1));
  document.querySelectorAll('[data-font]').forEach((button) => button.addEventListener('click', () => {
    const size = button.dataset.font;
    if (article) article.style.setProperty('--read-size', size + 'px');
    store('story-archive-font', size);
    document.querySelectorAll('[data-font]').forEach((item) => item.setAttribute('aria-pressed', item === button ? 'true' : 'false'));
  }));
  document.querySelectorAll('[data-leading]').forEach((button) => button.addEventListener('click', () => {
    const leading = button.dataset.leading;
    if (article) article.style.setProperty('--read-leading', leading);
    store('story-archive-leading', leading);
    document.querySelectorAll('[data-leading]').forEach((item) => item.setAttribute('aria-pressed', item === button ? 'true' : 'false'));
  }));
  const savedFont = load('story-archive-font');
  const savedLeading = load('story-archive-leading');
  if (savedFont) {
    if (article) article.style.setProperty('--read-size', savedFont + 'px');
    document.querySelectorAll('[data-font]').forEach((item) => item.setAttribute('aria-pressed', item.dataset.font === savedFont ? 'true' : 'false'));
  }
  if (savedLeading) {
    if (article) article.style.setProperty('--read-leading', savedLeading);
    document.querySelectorAll('[data-leading]').forEach((item) => item.setAttribute('aria-pressed', item.dataset.leading === savedLeading ? 'true' : 'false'));
  }
  const onScroll = () => {
    if (root.dataset.mode !== 'read' || progressBar === null) return;
    const height = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.width = (height <= 0 ? 0 : Math.min(100, window.scrollY / height * 100)) + '%';
  };
  document.addEventListener('scroll', onScroll, { passive: true });
  const tabGroup = (tabs, keyOf, panelFor) => {
    const select = (key, focus) => {
      tabs.forEach((tab) => {
        const on = keyOf(tab) === key;
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on && focus) tab.focus();
      });
      panelFor(key);
    };
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(keyOf(tab), false));
      tab.addEventListener('keydown', (event) => {
        let next = null;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        if (next !== null) { event.preventDefault(); select(keyOf(tabs[next]), true); }
      });
    });
    return select;
  };
  const dimTabs = [...document.querySelectorAll('.dimbtn')];
  const selectDim = tabGroup(dimTabs, (tab) => tab.dataset.dim, (code) => {
    document.querySelectorAll('.dimpane').forEach((pane) => { pane.hidden = pane.id !== 'pane-' + code; });
  });
  document.addEventListener('click', (event) => {
    const link = event.target.closest && event.target.closest('.deplink');
    if (link && document.getElementById('pane-' + link.dataset.dim)) selectDim(link.dataset.dim, true);
  });
  document.addEventListener('click', (event) => {
    const link = event.target.closest && event.target.closest('a[href^="#"]');
    if (!link) return;
    const id = link.getAttribute('href').slice(1);
    if (id.length === 0) return;
    const target = document.getElementById(id);
    if (target === null) return;
    event.preventDefault();
    if (root.dataset.mode === 'read') setMode('archive');
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try { history.replaceState(null, '', '#' + id); } catch (error) {}
  });
  tabGroup([...document.querySelectorAll('.chtab')], (tab) => tab.dataset.ch, (num) => {
    document.querySelectorAll('.chpanel').forEach((panel) => { panel.hidden = panel.id !== 'chpanel-' + num; });
  });
  const segs = [...document.querySelectorAll('.seg')];
  segs.forEach((seg) => seg.addEventListener('click', () => {
    segs.forEach((item) => item.setAttribute('aria-pressed', item === seg ? 'true' : 'false'));
    document.querySelectorAll('.partpane').forEach((pane) => { pane.hidden = pane.dataset.part !== seg.dataset.part; });
  }));
  document.querySelectorAll('.collapse').forEach((button) => button.addEventListener('click', () => {
    const target = document.getElementById(button.dataset.target);
    if (!target) return;
    target.open = false;
    const summary = target.querySelector('summary');
    if (summary) summary.scrollIntoView({ block: 'nearest' });
  }));
  document.querySelectorAll('.compare').forEach((button) => button.addEventListener('click', () => {
    const pop = document.getElementById('pop-' + button.dataset.outline);
    if (!pop) return;
    pop.hidden = !pop.hidden;
    button.setAttribute('aria-expanded', pop.hidden ? 'false' : 'true');
  }));
  let obligationFilter = 'all';
  const applyObligationFilter = () => {
    document.querySelectorAll('.obl li').forEach((item) => {
      const statusOk = obligationFilter === 'all' || item.dataset.status === obligationFilter;
      if (!statusOk) item.classList.add('is-miss');
      else if (!item.dataset.searchMiss) item.classList.remove('is-miss');
    });
  };
  document.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => {
    obligationFilter = button.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach((item) => item.setAttribute('aria-pressed', item === button ? 'true' : 'false'));
    applySearch();
  }));
  const clearMarks = (scope) => scope.querySelectorAll('mark.hit').forEach((mark) => {
    const text = document.createTextNode(mark.textContent || '');
    mark.replaceWith(text);
    text.parentNode && text.parentNode.normalize();
  });
  const markHits = (scope, query) => {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let current = walker.nextNode();
    while (current) { nodes.push(current); current = walker.nextNode(); }
    const needle = query.toLowerCase();
    nodes.forEach((node) => {
      const parent = node.parentElement;
      if (!parent || (parent.closest && parent.closest('svg,script,style,mark,input,button,textarea,select'))) return;
      const value = node.nodeValue || '';
      const lower = value.toLowerCase();
      if (!lower.includes(needle) || !node.parentNode) return;
      const fragment = document.createDocumentFragment();
      let cursor = 0;
      let at = lower.indexOf(needle, cursor);
      while (at >= 0) {
        fragment.append(document.createTextNode(value.slice(cursor, at)));
        const mark = document.createElement('mark');
        mark.className = 'hit';
        mark.textContent = value.slice(at, at + query.length);
        fragment.append(mark);
        cursor = at + query.length;
        at = lower.indexOf(needle, cursor);
      }
      fragment.append(document.createTextNode(value.slice(cursor)));
      node.parentNode.replaceChild(fragment, node);
    });
  };
  const applySearch = () => {
    const query = (search && search.value || '').trim();
    if (clearButton) clearButton.hidden = query.length === 0;
    if (archive) clearMarks(archive);
    const targets = [...document.querySelectorAll('[data-search]')];
    let hits = 0;
    targets.forEach((item) => {
      item.classList.remove('is-miss');
      delete item.dataset.searchMiss;
    });
    document.querySelectorAll('.obl li').forEach((item) => item.classList.remove('is-miss'));
    if (query.length === 0) {
      if (hitCount) hitCount.textContent = '';
      applyObligationFilter();
      return;
    }
    if (root.dataset.mode === 'read') setMode('archive');
    if (archive) markHits(archive, query);
    const needle = query.toLowerCase();
    targets.forEach((item) => {
      if (item.classList.contains('dimbtn') || item.classList.contains('dimpane')) return;
      const matched = (item.textContent || '').toLowerCase().includes(needle);
      if (matched) hits += 1;
      else { item.classList.add('is-miss'); item.dataset.searchMiss = '1'; }
    });
    dimTabs.forEach((tab) => {
      const pane = document.getElementById('pane-' + tab.dataset.dim);
      const blob = ((tab.textContent || '') + ' ' + (pane ? pane.textContent || '' : '')).toLowerCase();
      const matched = blob.includes(needle);
      tab.classList.toggle('is-miss', !matched);
      if (matched) delete tab.dataset.searchMiss;
      else tab.dataset.searchMiss = '1';
      if (pane) {
        pane.classList.toggle('is-miss', !matched);
        if (matched) delete pane.dataset.searchMiss;
        else pane.dataset.searchMiss = '1';
      }
      if (matched) hits += 1;
    });
    document.querySelectorAll('.obl li').forEach((item) => {
      if (!(item.textContent || '').toLowerCase().includes(query.toLowerCase())) item.dataset.searchMiss = '1';
    });
    applyObligationFilter();
    const visibleDim = dimTabs.find((tab) => !tab.classList.contains('is-miss'));
    if (visibleDim) selectDim(visibleDim.dataset.dim, false);
    if (hitCount) hitCount.textContent = hits + ' 处';
  };
  search && search.addEventListener('input', applySearch);
  clearButton && clearButton.addEventListener('click', () => { if (search) search.value = ''; applySearch(); search && search.focus(); });
  const dataEl = document.getElementById('rel-data');
  const wrap = document.querySelector('.relwrap');
  if (dataEl && wrap) {
    const data = JSON.parse(dataEl.textContent || '{"nodes":{},"edges":{}}');
    const tip = wrap.querySelector('.tip');
    const svg = wrap.querySelector('svg');
    let pinned = null;
    const text = (value) => {
      const node = document.createElement('span');
      node.textContent = value || '';
      return node;
    };
    const clear = () => { svg.classList.remove('dim'); svg.querySelectorAll('.lit, .on').forEach((el) => el.classList.remove('lit', 'on')); tip.hidden = true; };
    const light = (edgeTest, nodeTest) => {
      svg.classList.add('dim');
      svg.querySelectorAll('[data-edge]').forEach((el) => el.classList.toggle('lit', edgeTest(el.dataset.edge)));
      svg.querySelectorAll('.person').forEach((person) => person.classList.toggle('on', nodeTest(person.dataset.node)));
    };
    const place = (rect) => {
      tip.hidden = false;
      const host = wrap.getBoundingClientRect();
      let left = rect.left - host.left + rect.width / 2 - tip.offsetWidth / 2;
      left = Math.max(4, Math.min(left, host.width - tip.offsetWidth - 4));
      let top = rect.bottom - host.top + 8;
      if (top + tip.offsetHeight > host.height) top = Math.max(4, rect.top - host.top - tip.offsetHeight - 8);
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    };
    const fill = (title, meta, body) => {
      tip.replaceChildren();
      const strong = document.createElement('b');
      strong.textContent = title;
      const span = text(meta);
      const paragraph = document.createElement('p');
      paragraph.textContent = body;
      tip.append(strong, span, paragraph);
    };
    const showNode = (group) => {
      const code = group.dataset.node;
      const node = data.nodes[code] || { name: '', role: '', state: '' };
      fill(node.name, node.role, node.state);
      light((key) => data.edges[key] && (data.edges[key].a === code || data.edges[key].b === code), (id) => id === code);
      place(group.getBoundingClientRect());
    };
    const showEdge = (el) => {
      const edge = data.edges[el.dataset.edge];
      if (!edge) return;
      const left = data.nodes[edge.a] || { name: '' };
      const right = data.nodes[edge.b] || { name: '' };
      fill(left.name + ' · ' + right.name, edge.type, edge.state);
      light((key) => key === el.dataset.edge, (id) => id === edge.a || id === edge.b);
      place(el.getBoundingClientRect());
    };
    const bind = (el, show) => {
      el.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse' && pinned !== el) show(el); });
      el.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse' && pinned !== el) clear(); });
      el.addEventListener('click', (event) => { event.stopPropagation(); if (pinned === el) { pinned = null; clear(); } else { pinned = el; show(el); } });
    };
    svg.querySelectorAll('.person').forEach((group) => bind(group, showNode));
    svg.querySelectorAll('.hit, .elabel').forEach((el) => bind(el, showEdge));
    document.addEventListener('click', (event) => { if (pinned && !wrap.contains(event.target)) { pinned = null; clear(); } });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { pinned = null; clear(); } });
  }
  const heroReadCta = document.getElementById('hero-read-cta');
  heroReadCta && heroReadCta.addEventListener('click', () => setMode('read'));
  const topBtn = document.getElementById('ds-top-btn');
  topBtn && topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  const meridian = document.getElementById('meridian');
  const meridianFill = document.getElementById('meridian-fill');
  const stages = [...document.querySelectorAll('.stage')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let scrollRatio = 0;
  const syncScrollChoreography = () => {
    const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollRatio = Math.max(0, Math.min(1, window.scrollY / docH));
    if (topBtn) topBtn.hidden = window.scrollY < 360;
    if (meridian && meridianFill) {
      const rect = meridian.getBoundingClientRect();
      const fill = Math.max(0, Math.min(1, (window.innerHeight * 0.45 - rect.top) / Math.max(rect.height, 1)));
      meridianFill.style.transform = 'scaleY(' + fill.toFixed(4) + ')';
    }
    const anchor = window.innerHeight * 0.38;
    let activeStage = stages[0] || null;
    stages.forEach((stage) => {
      if (stage.getBoundingClientRect().top <= anchor) activeStage = stage;
    });
    stages.forEach((stage) => stage.classList.toggle('is-active', stage === activeStage));
  };
  document.addEventListener('scroll', syncScrollChoreography, { passive: true });
  window.addEventListener('resize', syncScrollChoreography, { passive: true });
  syncScrollChoreography();
  if (!reducedMotion && 'IntersectionObserver' in window) {
    const panels = [...document.querySelectorAll('.stage .panel')];
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
    panels.forEach((panel) => {
      if (panel.getBoundingClientRect().top > window.innerHeight * 0.96) {
        panel.classList.add('is-reveal');
        io.observe(panel);
      }
    });
  }
  const whaleStage = document.getElementById('ds-whale-stage');
  const sealBtn = document.getElementById('ds-seal-btn');
  const whisper = document.getElementById('ds-whisper');
  const whispers = [
    '小鲸娘正在守护全书伏笔 ✨',
    '悬停关系图可追踪角色连线',
    '顶部色盘支持五套主题切换',
    '点沉浸阅读进入追更模式',
    '单文件离线保存，分享不丢样式'
  ];
  let whisperIndex = 0;
  let leapTimer = null;
  const triggerWhaleLeap = () => {
    if (!whaleStage) return;
    whaleStage.classList.remove('is-leaping');
    void whaleStage.offsetWidth;
    whaleStage.classList.add('is-leaping');
    if (whisper) {
      whisper.textContent = whispers[whisperIndex % whispers.length];
      whisperIndex += 1;
    }
    if (leapTimer) clearTimeout(leapTimer);
    leapTimer = setTimeout(() => whaleStage.classList.remove('is-leaping'), 900);
  };
  whaleStage && whaleStage.addEventListener('click', triggerWhaleLeap);
  sealBtn && sealBtn.addEventListener('click', () => {
    if (root.dataset.mode === 'read') setMode('archive');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    triggerWhaleLeap();
  });
  let mouseX = 0.72;
  let mouseY = 0.28;
  if (!reducedMotion) {
    const stageSvg = whaleStage && whaleStage.querySelector('.ds-stage-svg');
    const heroCard = document.getElementById('hero-card');
    if (heroCard) {
      heroCard.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const rect = heroCard.getBoundingClientRect();
        const rx = (event.clientX - rect.left) / Math.max(rect.width, 1);
        const ry = (event.clientY - rect.top) / Math.max(rect.height, 1);
        const nx = rx - 0.5;
        const ny = ry - 0.5;
        heroCard.style.setProperty('--mx', (rx * 100).toFixed(1) + '%');
        heroCard.style.setProperty('--my', (ry * 100).toFixed(1) + '%');
        heroCard.style.transform = 'perspective(1200px) rotateX(' + (-ny * 2.2).toFixed(2) + 'deg) rotateY(' + (nx * 2.6).toFixed(2) + 'deg)';
        if (stageSvg) stageSvg.style.transform = 'translate3d(' + (nx * 14).toFixed(1) + 'px,' + (ny * 10).toFixed(1) + 'px,0)';
      });
      heroCard.addEventListener('pointerleave', () => {
        heroCard.style.transform = '';
        if (stageSvg) stageSvg.style.transform = '';
      });
    }
    window.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      mouseX = event.clientX / Math.max(window.innerWidth, 1);
      mouseY = 1 - event.clientY / Math.max(window.innerHeight, 1);
    }, { passive: true });
    const canvas = document.getElementById('ds-shader');
    const gl = canvas && (canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }) || canvas.getContext('experimental-webgl'));
    if (canvas && gl) {
      const vsSrc = 'attribute vec2 a_p;void main(){gl_Position=vec4(a_p,0.0,1.0);}';
      const fsSrc = 'precision mediump float;uniform vec2 u_r;uniform float u_t;uniform vec2 u_m;uniform float u_s;uniform float u_d;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.02+vec2(1.7,9.2);a*=0.5;}return v;}void main(){vec2 uv=gl_FragCoord.xy/u_r;vec2 q=vec2(fbm(uv*2.2+vec2(u_t*0.06,u_s*0.9)),fbm(uv*2.2+vec2(5.2,-u_t*0.05)));float f=fbm(uv*2.4+1.6*q+vec2(u_t*0.04,-u_s*0.6));float glow=exp(-distance(uv,u_m)*2.4)*0.35;vec3 darkA=vec3(0.027,0.051,0.106);vec3 darkB=vec3(0.09,0.18,0.44);vec3 darkC=vec3(0.22,0.74,0.97);vec3 lightA=vec3(0.929,0.949,0.984);vec3 lightB=vec3(0.82,0.89,1.0);vec3 lightC=vec3(0.68,0.89,0.99);vec3 cDark=mix(darkA,darkB,smoothstep(0.25,0.78,f))+darkC*(smoothstep(0.58,0.96,f)*0.32+glow*0.42);vec3 cLight=mix(lightA,lightB,smoothstep(0.22,0.78,f))+mix(vec3(0.0),lightC-lightB,smoothstep(0.55,0.95,f)*0.55+glow*0.4);gl_FragColor=vec4(mix(cLight,cDark,u_d),0.88);}';
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
      };
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      const prog = vs && fs ? gl.createProgram() : null;
      if (prog && vs && fs) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          gl.useProgram(prog);
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(prog, 'a_p');
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
          const uR = gl.getUniformLocation(prog, 'u_r');
          const uT = gl.getUniformLocation(prog, 'u_t');
          const uM = gl.getUniformLocation(prog, 'u_m');
          const uS = gl.getUniformLocation(prog, 'u_s');
          const uD = gl.getUniformLocation(prog, 'u_d');
          const resize = () => {
            const w = Math.max(160, Math.round(window.innerWidth * 0.5));
            const h = Math.max(120, Math.round(window.innerHeight * 0.5));
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
          };
          resize();
          window.addEventListener('resize', resize, { passive: true });
          const start = performance.now();
          const draw = (now) => {
            if (!document.hidden) {
              const dark = root.dataset.theme === 'dark' || (root.dataset.theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
              gl.uniform2f(uR, canvas.width, canvas.height);
              gl.uniform1f(uT, (now - start) * 0.001);
              gl.uniform2f(uM, mouseX, mouseY);
              gl.uniform1f(uS, scrollRatio);
              gl.uniform1f(uD, dark ? 1.0 : 0.0);
              gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
            requestAnimationFrame(draw);
          };
          requestAnimationFrame(draw);
        }
      }
    }
  }
  if (savedMode === 'read') setMode('read');
  else setMode('archive');
})();`
}
