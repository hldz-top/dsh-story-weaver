/** Deterministic zero-token writing gates: outline capacity, cross-chapter repetition, uncast appearances and style whitelists. */
import { describe, expect, it } from 'vitest'
import { detectAiTone } from '../src/ai-tone.ts'
import {
  CROSS_CHAPTER_MIN_SPAN, CROSS_CHAPTER_OVERLAP_THRESHOLD, detectCrossChapterRepetition, detectUncastLeaks,
  evaluateOutlineCapacity, extractStyleWhitelist, maskStyleWhitelist,
} from '../src/writing-gates.ts'
import { StageOutputSchemas } from '../src/stage-output.ts'
import type { WritingFixtureStage } from './support/writing-fixture.ts'
import { useWritingFixture } from './support/writing-fixture.ts'

const hy = (text: string): number => [...text].filter(char => /\p{Script=Han}/u.test(char)).length
const rules = (text: string, whitelist?: readonly string[]): string[] => detectAiTone(text, whitelist === undefined ? undefined : { whitelist }).markers.map(marker => marker.rule)

describe('evaluateOutlineCapacity', () => {
  const richScene = (id: string): { id: string; purpose: string; action: string } => ({
    id,
    purpose: '林澜在雾港码头核对这一处航标的编号和潮位，确认昨夜进港的船没有走错航道。',
    action: '林澜先向港务长出示灯谱，被对方以手续不全挡了回来；她改口说愿意代为校准潮位尺，才换来一次登船核对的机会。她借灯罩的反光看清船名，把编号抄进巡检簿，又在离开前故意把一支旧灯签落在舱门口，好让同伴第二天能循着灯签找到这艘船。港务长起了疑心，叫住她问了三个问题，她答得不快不慢，最后把话题引到明早的潮汐上。',
  })
  const thinScene = { id: 'scene-thin', purpose: '赶路。', action: '她继续赶路。' }
  const rich = { scenes: [richScene('scene-1'), richScene('scene-2'), richScene('scene-3')], obligations: [{ id: 'o1' }, { id: 'o2' }] }

  it('passes a plan whose stated scenes can carry the chapter minimum', () => {
    const report = evaluateOutlineCapacity(rich, { minChapterWords: 3000, maxChapterWords: 5000 })
    expect(report.ok).toBe(true)
    expect(report.warning).toBeNull()
    expect(report.thinSceneIds).toEqual([])
    expect(report.estimatedMinWords).toBeGreaterThanOrEqual(3000)
    expect(report.estimatedMaxWords).toBeGreaterThan(report.estimatedMinWords)
  })

  it('flags a one-scene outline and names the thin scene id', () => {
    const report = evaluateOutlineCapacity({ scenes: [thinScene], obligations: [{ id: 'o1' }] }, { minChapterWords: 3000, maxChapterWords: 5000 })
    expect(report.ok).toBe(false)
    expect(report.estimatedMinWords).toBeLessThan(3000)
    expect(report.thinSceneIds).toEqual(['scene-thin'])
    expect(report.warning).toContain('scene-thin')
    expect(report.warning).toContain('3000–5000 words')
    expect(report.warning).toContain('2–4 substantial scenes')
    expect(report.warning).toContain('before the body is generated')
  })

  it('leaves a short-chapter plan alone when the minimum is small', () => {
    const report = evaluateOutlineCapacity({ scenes: [thinScene], obligations: [{ id: 'o1' }] }, { minChapterWords: 500, maxChapterWords: 800 })
    expect(report.ok).toBe(true)
    expect(report.warning).toBeNull()
    expect(report.thinSceneIds).toEqual(['scene-thin'])
  })

  it('reports a plan with no scenes and an overly generous target', () => {
    const report = evaluateOutlineCapacity({ scenes: [], obligations: [] }, { minChapterWords: 3000 })
    expect(report.ok).toBe(false)
    expect(report.estimatedMinWords).toBe(0)
    expect(report.thinSceneIds).toEqual([])
    expect(report.warning).toContain('no scenes')
  })

  it('names a sparse scene inside an otherwise adequate plan without failing the plan', () => {
    const report = evaluateOutlineCapacity({ scenes: [richScene('scene-1'), thinScene, richScene('scene-3')], obligations: [{ id: 'o1' }] }, { minChapterWords: 3000 })
    expect(report.ok).toBe(true)
    expect(report.thinSceneIds).toEqual(['scene-thin'])
    expect(report.warning).toBeNull()
  })

  it('is deterministic and validates its limits', () => {
    expect(evaluateOutlineCapacity(rich, { minChapterWords: 3000 })).toEqual(evaluateOutlineCapacity(rich, { minChapterWords: 3000 }))
    expect(() => evaluateOutlineCapacity(rich, { minChapterWords: Number.NaN })).toThrow(RangeError)
    expect(() => evaluateOutlineCapacity(rich, { minChapterWords: -1 })).toThrow(RangeError)
    expect(() => evaluateOutlineCapacity(rich, { minChapterWords: 5000, maxChapterWords: 3000 })).toThrow(RangeError)
  })
})

describe('detectCrossChapterRepetition', () => {
  /** A once-per-chapter narration passage long enough to be a copied paragraph. */
  const COPIED = '林澜把铜制灯罩拆下来，用软布擦去盐霜，再沿着螺纹一寸一寸装回灯架。她走到潮位尺旁边，把今晚的水位记进巡检簿，又抬头看了看云层。沈舟从值班室端来一壶热水，两人对着海图核对船期，把最后一条航道标成浅色。风从防波堤外吹来，带着咸味和细碎的浪声。'
  const filler = (char: string, length = 240): string => char.repeat(length)

  it('leaves two ordinary chapters with recurring names and setting terms alone', () => {
    const prior = '林澜在雾港值夜，把航标守则又读了一遍。她擦净灯罩，记下水尺读数，听着远处的船笛慢慢睡着。'
    const next = '沈舟清晨来到塔下，林澜已经把航标守则抄在墙上。两人沿着防波堤检查缆绳，把昨夜的风向与船期重新核对。'
    const report = detectCrossChapterRepetition(next, [prior])
    expect(report.blocked).toBe(false)
    expect(report.overlapRatio).toBe(0)
    expect(report.repeatedShingles).toEqual([])
    expect(report.matchedChapters).toEqual([])
    expect(report.summary).toContain('No blocking cross-chapter repetition')
  })

  it('never counts a template sentence that repeats inside both chapters', () => {
    const template = '林澜把灯罩擦净，记下水尺读数。'
    const report = detectCrossChapterRepetition(`${template.repeat(8)}${filler('夜', 60)}`, [`${template.repeat(8)}${filler('雾', 60)}`])
    expect(report.blocked).toBe(false)
    expect(report.repeatedShingles).toEqual([])
  })

  it('blocks an extensive copy-paste and reports the matched chapter', () => {
    const prior = `${filler('雾')}${COPIED}${filler('灯')}`
    const next = `${filler('夜')}${COPIED}${filler('光')}`
    const report = detectCrossChapterRepetition(next, [prior])
    expect(report.blocked).toBe(true)
    expect(report.overlapRatio).toBeGreaterThanOrEqual(CROSS_CHAPTER_OVERLAP_THRESHOLD)
    expect(report.matchedChapters).toEqual([1])
    expect(report.repeatedShingles.length).toBeGreaterThan(0)
    expect(report.repeatedShingles.every(shingle => hy(shingle) === 8)).toBe(true)
    expect(report.summary).toContain('Blocking cross-chapter repetition')
  })

  it('blocks one long contiguous span even when the chapter-wide ratio is small', () => {
    const span = COPIED.slice(0, 44)
    expect(hy(span)).toBeGreaterThanOrEqual(CROSS_CHAPTER_MIN_SPAN)
    const report = detectCrossChapterRepetition(`${filler('夜', 400)}${span}${filler('光', 400)}`, [`${filler('雾', 400)}${span}${filler('灯', 400)}`])
    expect(report.overlapRatio).toBeLessThan(CROSS_CHAPTER_OVERLAP_THRESHOLD)
    expect(report.blocked).toBe(true)
  })

  it('does not treat an identical dialogue line as copied narration', () => {
    const dialogue = '「这句话我在两章里都说了，可它是台词，不是旁白。」'
    const report = detectCrossChapterRepetition(`${dialogue}${filler('夜', 120)}`, [`${dialogue}${filler('雾', 120)}`])
    expect(report.repeatedShingles).toEqual([])
    expect(report.blocked).toBe(false)
  })

  it('compares only the last ten chapters by default and honours an explicit window', () => {
    const span = COPIED.slice(0, 44)
    const priors = Array.from({ length: 12 }, (_, index) => `${filler('灯', 40)}第${index + 1}夜${filler('雾', 40)}`)
    priors[0] = `${filler('雾', 40)}${span}${filler('晨', 40)}`
    const current = `${filler('夜', 40)}${span}${filler('光', 40)}`
    const recent = detectCrossChapterRepetition(current, priors)
    expect(recent.blocked).toBe(false)
    expect(recent.matchedChapters).toEqual([])
    const all = detectCrossChapterRepetition(current, priors, { window: 12 })
    expect(all.blocked).toBe(true)
    expect(all.matchedChapters).toEqual([1])
    const single = detectCrossChapterRepetition(current, [priors[0]!], { window: 1 })
    expect(single.blocked).toBe(true)
  })

  it('handles short or empty inputs and validates its options', () => {
    expect(detectCrossChapterRepetition('短', [])).toMatchObject({ blocked: false, overlapRatio: 0, matchedChapters: [] })
    expect(detectCrossChapterRepetition('这一段只有八个汉字而已', []).summary).toContain('No earlier chapter body')
    expect(detectCrossChapterRepetition('短', ['也不长']).summary).toContain('shorter than 8 characters')
    expect(() => detectCrossChapterRepetition('这一章有一句足够长的话', ['这一章也有一句足够长的话'], { window: 0 })).toThrow(RangeError)
    expect(() => detectCrossChapterRepetition('这一章有一句足够长的话', ['这一章也有一句足够长的话'], { shingleSize: 1 })).toThrow(RangeError)
    expect(() => detectCrossChapterRepetition('这一章有一句足够长的话', ['这一章也有一句足够长的话'], { overlapThreshold: -0.1 })).toThrow(RangeError)
    expect(() => detectCrossChapterRepetition('这一章有一句足够长的话', ['这一章也有一句足够长的话'], { minRepeatSpan: 3 })).toThrow(RangeError)
  })

  it('is deterministic', () => {
    const prior = `${filler('雾')}${COPIED}${filler('灯')}`
    const next = `${filler('夜')}${COPIED}${filler('光')}`
    expect(detectCrossChapterRepetition(next, [prior])).toEqual(detectCrossChapterRepetition(next, [prior]))
  })
})

describe('detectUncastLeaks', () => {
  const roster = ['林澜', '沈舟', '王二']
  const body = (text: string): string => `雾还没有散。${text}林澜把灯罩扣回灯架，海面安静下来。`

  it('passes a chapter whose body only uses its declared cast', () => {
    expect(detectUncastLeaks(body('沈舟说今晚潮位偏高。'), roster, ['林澜', '沈舟'], '')).toEqual({ leakedNames: [], warning: null })
  })

  it('flags a known character mentioned twice outside the cast and outline', () => {
    const report = detectUncastLeaks(body('王二推门进来。王二没有坐下。'), roster, ['林澜'], '')
    expect(report.leakedNames).toEqual(['王二'])
    expect(report.warning).toContain('王二')
    expect(report.warning).toContain('2 mentions')
    expect(report.warning).toContain("chapter's cast")
    expect(report.warning).toContain('spoil a later arc')
  })

  it('flags one mention when the name is used as a dialogue speaker', () => {
    const report = detectUncastLeaks(body('「灯还亮着。」王二说。'), roster, ['林澜'], '')
    expect(report.leakedNames).toEqual(['王二'])
    expect(report.warning).toContain('dialogue attribution')
  })

  it('does not flag an incidental single mention', () => {
    expect(detectUncastLeaks(body('门外闪过王二的影子。'), roster, ['林澜'], '').leakedNames).toEqual([])
  })

  it('exempts a name the chapter declared or its outline planned', () => {
    expect(detectUncastLeaks(body('王二推门进来。王二没有坐下。'), roster, ['林澜', '王二'], '').leakedNames).toEqual([])
    expect(detectUncastLeaks(body('王二推门进来。王二没有坐下。'), roster, ['林澜'], '王二在门外等候。').leakedNames).toEqual([])
  })

  it('ignores one-character roster entries and duplicate names', () => {
    expect(detectUncastLeaks(body('林在场。林在场。'), ['林', '林澜'], [], '').leakedNames).toEqual([])
    expect(detectUncastLeaks(body('王二推门进来。王二没有坐下。'), ['王二', '王二'], [], '').leakedNames).toEqual(['王二'])
  })

  it('is deterministic and reports names in roster order', () => {
    const report = detectUncastLeaks(body('王二推门进来。王二没有坐下。沈舟跟进来。沈舟也没有坐下。'), ['沈舟', '王二'], [], '')
    expect(report.leakedNames).toEqual(['沈舟', '王二'])
    expect(report).toEqual(detectUncastLeaks(body('王二推门进来。王二没有坐下。沈舟跟进来。沈舟也没有坐下。'), ['沈舟', '王二'], [], ''))
  })
})

describe('style whitelist', () => {
  const brief = [
    '# 创作简报',
    '',
    '## 口头禅',
    '- 「格局打开」',
    '- “稳住，别慌”',
    '',
    '## 高频梗',
    '- 『灯亮着呢』',
    '',
    '## 保留表达',
    '- "潮水会记得"',
    '',
    '## 白名单',
    "- '守灯人不说谎'",
    '',
    '## 其他',
    '他说「这句只是举例」。',
  ].join('\n')

  it('extracts quoted motifs from every author section and ignores unrelated quotations', () => {
    expect(extractStyleWhitelist([brief])).toEqual(['格局打开', '稳住，别慌', '灯亮着呢', '潮水会记得', '守灯人不说谎'])
  })

  it('adds the configured list and removes duplicates', () => {
    const phrases = extractStyleWhitelist([brief], ['格局打开', '风会停', '  '])
    expect(phrases).toEqual(['格局打开', '稳住，别慌', '灯亮着呢', '潮水会记得', '守灯人不说谎', '风会停'])
  })

  it('reads quoted motifs declared inline on the marker line', () => {
    expect(extractStyleWhitelist(['口头禅：「行吧行吧」；保留表达：『慢慢来』'])).toEqual(['行吧行吧', '慢慢来'])
  })

  it('masks a phrase with same-length neutral placeholders', () => {
    const text = '他抬头看了看灯，没有再说话。'
    const masked = maskStyleWhitelist(text, ['看了看灯'])
    expect(masked.length).toBe(text.length)
    expect(masked).not.toContain('看了看灯')
    expect([...masked].filter(char => char === '○')).toHaveLength(4)
    expect(maskStyleWhitelist('a.b*c', ['a.b*c'])).toBe('○○○○○')
    expect(maskStyleWhitelist(text, [])).toBe(text)
    expect(maskStyleWhitelist(text, ['  '])).toBe(text)
  })

  it('suppresses an AI-tone marker hidden inside an author catchphrase', () => {
    const narration = '他把茶碗放下。说白了，规矩就是规矩。\n雾散了，船还没有来。'
    expect(rules(narration)).toContain('opener')
    expect(rules(narration, extractStyleWhitelist(['## 口头禅\n- 「说白了，规矩就是规矩」']))).not.toContain('opener')
    expect(rules(narration, ['说白了，规矩就是规矩'])).not.toContain('opener')
    // The optional argument is additive: an absent or empty whitelist is the historical report.
    expect(detectAiTone(narration)).toEqual(detectAiTone(narration, { whitelist: [] }))
  })
})

/** @returns The body review stage of one fixture run. */
function bodyReview(stages: Iterable<WritingFixtureStage>): WritingFixtureStage | undefined {
  for (const stage of stages) if (stage.kind === 'review' && typeof stage.task?.measuredWordCount === 'number') return stage
  return undefined
}

/** @returns One stage task parsed from its exact model-visible envelope. */
function taskOf(stage: WritingFixtureStage): Record<string, unknown> {
  return JSON.parse((stage.data as { task: string }).task) as Record<string, unknown>
}

describe('writing-runner integration', () => {
  it('hands a thin chapter outline its capacity report before the body is written', { timeout: 120_000 }, async () => {
    const fixture = await useWritingFixture({ executionLimits: { researchEnabled: false, maxRepairAttempts: 1 } })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    const review = [...fixture.stages.values()].find(stage => stage.kind === 'review' && stage.task?.reviewed !== undefined && stage.sources.get(stage.task.reviewed.artifactId)?.kind === 'chapter-outline')
    if (review === undefined) throw new Error('No chapter-outline review ran')
    const capacity = taskOf(review).outlineCapacity as { ok: boolean; estimatedMinWords: number; thinSceneIds: string[]; warning: string } | undefined
    expect(capacity?.ok).toBe(false)
    expect(capacity?.estimatedMinWords).toBeLessThan(3000)
    expect(capacity?.thinSceneIds).toEqual(['chapter-1-scene-1'])
    expect(capacity?.warning).toContain('chapter-1-scene-1')
    // Advisory only: the chapter still reaches the body stage and applies.
    expect(outcome.value.attempts.some(item => item.key.startsWith('body/1/candidate/'))).toBe(true)
    expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
  })

  it('rejects a body copying the previous chapter and applies the clean repair', { timeout: 180_000 }, async () => {
    // A passage that appears once per chapter. The fixture template repeats inside every scene, so only this appended
    // paragraph is genuine cross-chapter copy-paste.
    const copied = [
      '林澜把铜制灯罩拆下来，用软布擦去盐霜，再沿着螺纹一寸一寸装回灯架。',
      '她走到潮位尺旁边，把今晚的水位记进巡检簿，又抬头看了看云层。',
      '沈舟从值班室端来一壶热水，两人对着海图核对船期，把最后一条航道标成浅色。',
      '风从防波堤外吹来，带着咸味和细碎的浪声，灯楼上的铁链轻轻碰着石墙。',
      '港务长在楼下喊了一声，问他们何时能交出这一夜的记录；林澜答得平静，只说还差最后一段航标没有核完。',
      '沈舟把旧灯签收进木匣，又从抽屉里取出一卷新的灯芯，剪成同样长短，依次排在桌面上。',
      '潮水正在退，露出湿滑的石阶和几块被浪磨圆的旧砖；远处有船收帆，桅杆在雾里慢慢低下去。',
      '林澜合上巡检簿，把笔插回衣袋，确认门闩已经扣好，才和沈舟一起走下灯楼的窄梯。',
      '他们在值班室门口分开，各自回屋休息，约好天亮以后再去核对最后一处航标。',
      '窗外的雾渐渐散开，港口的灯一盏接一盏熄灭，只剩下塔顶那一盏还亮着。',
    ].join('')
    const intervene = (stage: WritingFixtureStage, output: object): object => {
      if (stage.kind !== 'body' || stage.task?.chapterNumber !== 2 || stage.task.validationError != null) return output
      const body = output as { scenes: { sceneId: string; text: string }[] }
      return { ...body, scenes: body.scenes.map((scene, index) => index === 0 ? { ...scene, text: `${scene.text}${copied}` } : scene) }
    }
    let chapter = 0
    const fixture = await useWritingFixture({
      executionLimits: { researchEnabled: false, maxRepairAttempts: 1, maxParallelStages: 1 },
      intervene(stage, output) {
        if (stage.kind === 'body' && stage.task?.chapterNumber === 1 && stage.task.validationError == null) {
          chapter += 1
          const body = output as { scenes: { sceneId: string; text: string }[] }
          return { ...body, scenes: body.scenes.map((scene, index) => index === 0 ? { ...scene, text: `${scene.text}${copied}` } : scene) }
        }
        return intervene(stage, output)
      },
    })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 2, throughChapter: 2 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(chapter).toBe(1)
    expect(outcome.value.error).toBeNull()
    expect(outcome.value.status).toBe('completed')
    const repaired = outcome.value.attempts.find(item => item.key === 'body/2/candidate/1' && item.status === 'succeeded')
    expect(repaired).toBeDefined()
    const repair = [...fixture.stages.values()].find(stage => stage.kind === 'body' && stage.task?.chapterNumber === 2 && stage.task.validationError != null)
    expect(repair?.task?.validationError).toContain('copies earlier narration verbatim')
    expect(repair?.task?.validationError).toContain('Blocking cross-chapter repetition')
    const evidence = [...fixture.stages.values()]
      .map(stage => taskOf(stage).crossChapterRepetition as { blocked?: boolean; matchedChapters?: number[] } | undefined)
      .find(value => value?.blocked === true)
    expect(evidence?.matchedChapters).toEqual([1])
    const applied = fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters.find(item => item.chapterNumber === 2)
    const stored = StageOutputSchemas.body.parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: applied!.body.id }).text))
    expect(stored.scenes[0]!.text).not.toContain('铜制灯罩拆下来')
  })

  it('attaches an uncast appearance to the body review without failing the chapter', { timeout: 120_000 }, async () => {
    const fixture = await useWritingFixture({
      executionLimits: { researchEnabled: false, maxRepairAttempts: 1 },
      intervene(stage, output) {
        if (stage.kind === 'book-outline') {
          const outline = output as { characterArcs: { character: string; development: string }[] }
          return { ...outline, characterArcs: [...outline.characterArcs, { character: '沈舟', development: '在雾港替林澜守住灯塔。' }] }
        }
        if (stage.kind !== 'body' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
        const body = output as { scenes: { sceneId: string; text: string }[] }
        return { ...body, scenes: body.scenes.map((scene, index) => index === 0 ? { ...scene, text: `${scene.text}沈舟提着灯站在门外。沈舟没有进来。` } : scene) }
      },
    })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    const review = bodyReview(fixture.stages.values())
    if (review === undefined) throw new Error('No body review ran')
    const leaks = taskOf(review).uncastLeaks as { leakedNames: string[]; warning: string } | undefined
    expect(leaks?.leakedNames).toEqual(['沈舟'])
    expect(leaks?.warning).toContain('沈舟')
  })

  it('masks the brief catchphrase before scanning body narration for AI tone', { timeout: 180_000 }, async () => {
    const write = async (brief: string): Promise<string[]> => {
      const fixture = await useWritingFixture({
        brief,
        executionLimits: { researchEnabled: false, maxRepairAttempts: 1 },
        intervene(stage, output) {
          if (stage.kind !== 'body' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
          const body = output as { scenes: { sceneId: string; text: string }[] }
          return { ...body, scenes: body.scenes.map((scene, index) => index === 0 ? { ...scene, text: `说白了，规矩就是规矩。${scene.text}` } : scene) }
        },
      })
      const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
      if (outcome.status === 'rejected') throw outcome.reason
      const review = bodyReview(fixture.stages.values())
      if (review === undefined) throw new Error('No body review ran')
      const markers = (taskOf(review!).aiToneMarkers as { markers: { rule: string }[] }).markers
      return markers.map(marker => marker.rule)
    }
    const premise = '守灯人林澜在虚构雾港追查失踪船只。请完成三章故事，每章三千至五千字。'
    expect(await write(premise)).toContain('opener')
    expect(await write(`${premise}\n\n## 口头禅\n- 「说白了，规矩就是规矩」`)).not.toContain('opener')
  })
})
