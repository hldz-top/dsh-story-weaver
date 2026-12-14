/**
 * Version 22 makes a reader-facing book outline, not a planning worksheet.
 *
 * These cases freeze every version-1..21 book-outline prompt byte, prove that version 22 mandates the plain-Chinese
 * `## 故事简介` and `## 分章剧情梗概` sections while forbidding structural and editorial jargon in `contentMarkdown`,
 * prove that only the version-22 book-outline review gains the advisory plain-story note, and prove that version 22
 * publishes the same output schema as version 21. Older versions keep their bytes and their schemas.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { nativeStageOutputSchema } from '../src/native-stage-schema.ts'
import { buildStagePrompt, CURRENT_PROMPT_VERSION, PROMPT_VERSIONS } from '../src/stage-prompts.ts'

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')
const base = {
  novelId: 'novel_00000000-0000-4000-8000-000000000000' as never,
  inputs: [{ artifactId: 'artifact_00000000-0000-4000-8000-000000000001' as never, sha256: '0'.repeat(64), kind: 'settings' as const, chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}

/** Structural and editorial vocabulary the plain-language sections must never carry. */
const JARGON = ['起势弧', '三幕式', '价值极性翻转', '义务ID', '阶段目标', '核心矛盾递进', '文本框架', '结构化节点'] as const

/** SHA-256 of the version-20/21 prompts. Version 22 must add no byte to any of them. */
const frozenV21 = {
  'book-outline': '5de8ae3ed1a5492f62c01be4eb36060409fd3483b1cdadad93140baca755eda8',
  'review-book-outline': 'a30003407922081da024259f709fed73f6c9c781c76d60ca7f333849bfb62816',
} as const

describe('version 22 stays rebuildable while version 23 is the new run version', () => {
  it('records version 22 for new runs and keeps every earlier version rebuildable', () => {
    expect(CURRENT_PROMPT_VERSION).toBe(23)
    expect(PROMPT_VERSIONS).toContain(21)
    expect(PROMPT_VERSIONS).toContain(22)
    expect(PROMPT_VERSIONS.at(-1)).toBe(23)
    expect([...PROMPT_VERSIONS]).toEqual([...PROMPT_VERSIONS].sort((left, right) => left - right))
    expect(new Set(PROMPT_VERSIONS).size).toBe(PROMPT_VERSIONS.length)
  })

  it('rebuilds the version-20 and version-21 book-outline prompts byte for byte', () => {
    expect(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 21 })).toBe(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 20 }))
    expect(sha256(buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 21 }))).toBe(frozenV21['book-outline'])
    expect(sha256(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: 21 }))).toBe(frozenV21['review-book-outline'])
  })

  it('adds no plain-language sentence to any version before 22', () => {
    for (const version of PROMPT_VERSIONS.filter(version => version < 22)) {
      const book = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: version })
      expect(book, `book-outline v${version}`).not.toContain('## 故事简介')
      expect(book, `book-outline v${version}`).not.toContain('分章剧情梗概')
      const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: version })
      expect(review, `review v${version}`).not.toContain('## 故事简介')
      expect(review, `review v${version}`).not.toContain('分章剧情梗概')
    }
  })

  it('publishes the same book-outline output schema as version 21', () => {
    expect(nativeStageOutputSchema('book-outline', 22)).toEqual(nativeStageOutputSchema('book-outline', 21))
    expect(nativeStageOutputSchema('review', 22)).toEqual(nativeStageOutputSchema('review', 21))
  })
})

describe('version-22 book outline tells the story in plain Chinese', () => {
  it('mandates the story overview first and the plain chapter beats after it', () => {
    const book = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 22 })
    expect(book).toContain('## 故事简介')
    expect(book).toContain('## 分章剧情梗概')
    expect(book).toContain('150–300 个汉字')
    expect(book).toContain('主角是谁')
    expect(book).toContain('具体的麻烦或变故')
    expect(book).toContain('压力与赌注如何一层层加码')
    expect(book).toContain('故事最后落在哪里')
    // The chapter beats are 2–3 plain sentences that name the events, the reaction and the cliffhanger.
    expect(book).toContain('每章用 2–3 句大白话')
    expect(book).toContain('这一章实际发生了什么')
    expect(book).toContain('主角怎么反应')
    expect(book).toContain('章末停在哪个悬念或变故上')
    // A document a reader can enjoy, not a worksheet.
    expect(book).toContain('是给读者看的文档')
    expect(book).toContain('像把一本好书推荐给朋友')
  })

  it('forbids every structural and editorial term inside contentMarkdown', () => {
    const book = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 22 })
    expect(book).toContain('严禁在 contentMarkdown 里出现结构性、审校性或机器跟踪术语')
    for (const term of JARGON) expect(book, term).toContain(term)
    // The formal contract stays in the structured JSON fields instead.
    expect(book).toContain('chapters[].obligations')
    expect(book).toContain('chapters[].purpose')
    expect(book).toContain('characterArcs')
    expect(book).toContain('ending')
    expect(book).toContain('contentMarkdown 只讲故事本身')
  })

  it('layers the plain-language rules over every earlier planning rule', () => {
    const book = buildStagePrompt({ ...base, kind: 'book-outline', promptVersion: 22 })
    expect(book).toContain('每章只规划 3–5 条结果级必做事件')
    expect(book).toContain('每章必须形成一条完整的情绪波浪')
    expect(book).toContain('严禁把整章安排成一路顺风')
  })
})

describe('version-22 book-outline review advisory', () => {
  it('adds an advisory style note that never blocks', () => {
    const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: 22 })
    expect(review).toContain('## 故事简介')
    expect(review).toContain('## 分章剧情梗概')
    expect(review).toContain('severity 为 advisory')
    expect(review).toContain('category 为 style')
    expect(review).toContain('永远不得判 blocking')
    expect(review).toContain('也不得因此拒收大纲或要求返修')
    expect(review).toContain('缺少这段白话故事简介')
    for (const term of JARGON) expect(review, term).toContain(term)
  })

  it('keeps the note off every other reviewed stage and off earlier versions', () => {
    expect(buildStagePrompt({ ...base, kind: 'review', reviewedKind: 'book-outline', promptVersion: 21 })).not.toContain('severity 为 advisory')
    for (const reviewedKind of ['settings', 'chapter-outline', 'body', 'continuity'] as const) {
      const review = buildStagePrompt({ ...base, kind: 'review', reviewedKind, promptVersion: 22 })
      expect(review, reviewedKind).not.toContain('缺少这段白话故事简介')
    }
    expect(buildStagePrompt({ ...base, kind: 'chapter-outline', promptVersion: 22 })).not.toContain('## 故事简介')
    expect(buildStagePrompt({ ...base, kind: 'body', promptVersion: 22 })).not.toContain('## 故事简介')
  })
})
