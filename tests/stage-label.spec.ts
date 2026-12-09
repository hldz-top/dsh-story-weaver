import { expect, it } from 'vitest'
import { formatStageLabel } from '../src/stage-label.ts'

/** A real novel title. It must never leak into a drawer label: the narrow list would truncate the step instead. */
const title = '绝对幸运修仙'
/** The old book-and-step separator. A label that contains it still carries a title prefix. */
const TITLE_SEPARATOR = ' · '

/**
 * Real key shapes `src/writing-runner.ts` passes to `stage(...)` and `capture(...)`.
 * The chapter prefixes are `chapter-outline/`, `body/`, `polish/`, `continuity/` and `continuity-snapshot/`; the runner has no
 * `chapter/` or `chapters/` prefix, and a repair of an applied artifact adds `revision/<artifactId>/` in front.
 */
const stages = [
  // Settings batch draft, its candidate slots and its repair.
  ['settings/batch/a1-a2/draft', '设定起草'],
  ['settings/batch/a1-a2/draft/candidate/1', '设定起草·候选2'],
  ['settings/batch/a1-a2/draft/repair/2', '设定返修2'],
  ['settings/repair/a1-a2', '设定修补'],
  ['settings/repair/a1-a2/repair/1', '设定修补'],
  ['settings/batch/a1-a2/fix', '设定修补'],
  // Cross-dimension consistency review.
  ['settings/collection/0/review/0', '设定一致性评审'],
  ['settings/collection/1/review/0', '设定一致性评审1'],
  // One settings dimension: draft, repair, review, research and its character-card patch.
  ['settings/0/e5/candidate/0', '设定e5起草'],
  ['settings/0/e5/candidate/1', '设定e5返修1'],
  ['settings/0/e5/candidate/0/n/1', '设定e5起草'],
  ['settings/0/e5/candidate/0/review/0', '设定e5评审'],
  ['settings/0/e5/research/planning', '设定e5研究规划'],
  ['settings/0/e5/research', '设定e5研究'],
  ['settings/0/e5/candidate/0/card/1', '人物卡修补·e5'],
  ['character-patch', '人物卡修补'],
  ['character-patch/e5', '人物卡修补·e5'],
  // Book outline: draft, repair, review, evidence repair, research, patch.
  ['book-outline/book/candidate/0', '全书大纲'],
  ['book-outline/book/candidate/1', '全书大纲返修1'],
  ['book-outline/book/candidate/0/review/0', '全书大纲评审'],
  ['book-outline/book/candidate/0/review/0/citations', '全书大纲引用修复'],
  ['book-outline/book/research/planning', '全书大纲研究规划'],
  ['book-outline/book/research', '全书大纲研究'],
  ['book-outline/book/candidate/1/patch', '全书大纲补丁'],
  // Chapter outline: draft, repair, review, patch, evidence repair, research.
  // The runner's outline patch stage reuses the candidate key, so only a `/patch` marker can name it; the body's
  // second patch attempt is the real `/schema` key below.
  ['chapter-outline/3/candidate/0', '第3章章纲'],
  ['chapter-outline/3/candidate/2', '第3章章纲返修2'],
  ['chapter-outline/3/candidate/0/review/1', '第3章章纲评审'],
  ['chapter-outline/3/candidate/1/patch', '第3章章纲补丁'],
  ['chapter-outline/3/candidate/0/review/0/citations', '第3章引用修复'],
  ['chapter-outline/3/research/planning', '第3章研究规划'],
  ['chapter-outline/3/research/repair/1', '第3章外部研究'],
  // Chapter body: draft, full rewrite, repair, patch, review, evidence repair, research.
  ['body/7/candidate/0', '第7章正文'],
  ['body/7/candidate/0/full', '第7章正文全文重写'],
  ['body/7/candidate/1', '第7章正文返修1'],
  ['body/7/candidate/1/schema', '第7章正文补丁'],
  ['body/7/candidate/0/review/0', '第7章正文评审'],
  ['body/7/candidate/0/review/2/citations', '第7章引用修复'],
  ['body/7/research/planning', '第7章研究规划'],
  ['body/7/research', '第7章外部研究'],
  // Optional body polish: first attempt, its single guardrail repair, and the evidence repair of its review.
  ['polish/7/candidate/0', '第7章正文润色'],
  ['polish/7/candidate/1', '第7章润色返修1'],
  ['polish/7/repair/1', '第7章润色返修1'],
  ['polish/7/candidate/0/review/0/citations', '第7章引用修复'],
  // Chapter continuity and the host-copied snapshot.
  ['continuity/7/candidate/0', '第7章连续性'],
  ['continuity/7/candidate/1', '第7章连续性返修1'],
  ['continuity/7/candidate/0/review/0', '第7章连续性评审'],
  ['continuity-snapshot/7/host', '第7章快照'],
  // The same stages re-run after an applied artifact changed. A revised settings dimension names no round.
  ['revision/artifact_1234abcd/settings/0/e5/candidate/0', '设定e5起草'],
  ['revision/artifact_1234abcd/settings/e5/candidate/2', '设定e5返修2'],
  ['revision/artifact_1234abcd/settings/e5/candidate/0/card/1', '人物卡修补·e5'],
  ['revision/artifact_1234abcd/settings/e5/research/planning', '设定e5研究规划'],
  ['revision/artifact_1234abcd/settings/e5/candidate/0/review/0/citations', '设定e5引用修复'],
  ['revision/artifact_1234abcd/chapter-outline/2/candidate/0', '第2章章纲'],
  ['revision/artifact_1234abcd/body/2/candidate/0/review/0', '第2章正文评审'],
  // A key that names only the evidence repair.
  ['citation', '引用修复'],
] as const

/**
 * Only Chinese, digits, the retry/separator dots and a settings dimension code may appear; the label keeps no book
 * title, so it also has no ` · ` separator and no space at all.
 */
function expectReadable(label: string): void {
  expect(label).not.toContain('attempt_')
  expect(label).not.toContain(TITLE_SEPARATOR)
  expect(label).not.toContain(title)
  expect(label).not.toMatch(/[a-z]{2,}/iu)
  expect(label.replace(/[a-g][0-9]+/gu, '')).toMatch(/^[\u4e00-\u9fff0-9·]+$/u)
  expect(label.trim()).toBe(label)
}

it.each(stages)('formats %s as %s without a book prefix', (key, expected) => {
  const label = formatStageLabel(key)
  expect(label).toBe(expected)
  expectReadable(label)
})

it('keeps the step name alone, with no title prefix', () => {
  expect(formatStageLabel('body/1/candidate/0')).toBe('第1章正文')
  expect(formatStageLabel('chapter-outline/1/candidate/0')).toBe('第1章章纲')
  expect(formatStageLabel('settings/0/e5/candidate/0')).toBe('设定e5起草')
  expect(formatStageLabel('book-outline/book/candidate/0')).toBe('全书大纲')
})

it('adds the retry suffix only for a positive retry index', () => {
  expect(formatStageLabel('body/3/candidate/0', 2)).toBe('第3章正文·重试2')
  expect(formatStageLabel('polish/3/candidate/0', 2)).toBe('第3章正文润色·重试2')
  expect(formatStageLabel('polish/3/candidate/1')).toBe('第3章润色返修1')
  expect(formatStageLabel('chapter-outline/3/candidate/0/review/1', 1)).toBe('第3章章纲评审·重试1')
  expect(formatStageLabel('body/3/candidate/0', 0)).toBe('第3章正文')
  expect(formatStageLabel('body/3/candidate/0')).toBe('第3章正文')
  expect(formatStageLabel('settings/repair/a1', 3)).toBe('设定修补·重试3')
  expectReadable(formatStageLabel('body/3/candidate/0', 12))
})

it('never exposes an unforeseen key or an attempt id', () => {
  for (const key of ['mystery/stage/42', 'stage-7f3a2b1c', '', '   ', 'attempt_32fef58a-6599-4c1f-9d33-2f3f0a0e1b2c']) {
    const label = formatStageLabel(key)
    expect(label).toBe('写作阶段')
    expect(label).not.toContain('attempt_')
    expect(label).not.toContain(TITLE_SEPARATOR)
    expectReadable(label)
  }
  expect(formatStageLabel('attempt_32fef58a', 1)).toBe('写作阶段·重试1')
})

it('reads a citation repair key without its settings round', () => {
  expect(formatStageLabel('settings/0/e5/candidate/0/review/0/citations')).toBe('设定e5引用修复')
  expect(formatStageLabel('settings/collection/0/review/0/citations')).toBe('设定引用修复')
})
