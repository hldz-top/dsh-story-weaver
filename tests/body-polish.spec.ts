/** The optional sixth stage: a deterministic polish guardrail and the real runner path that applies a passing rewrite. */
import { describe, expect, it } from 'vitest'
import type { GenerateOptions } from '@deepseek-ai/dsh-llm'
import { POLISH_WORD_DRIFT_RATIO, scanAiTone, validatePolishedBody, type PolishGuardrailInput } from '../src/body-polish.ts'
import { StageOutputSchemas, type BodyOutput } from '../src/stage-output.ts'
import { RUN_PROGRESS_RECORD_TYPE } from '../src/stage-deliveries.ts'
import { normalizeWritingModel } from '../src/writing-model.ts'
import { useWritingFixture } from './support/writing-fixture.ts'

const INPUT_REF = 'artifact_00000000-0000-4000-8000-000000000001'
/** The fixture's deterministic polish reply suffix, which proves which artifact continuity and application read. */
const POLISH_MARKER = '润色定稿'

/** @param chapterNumber - Chapter identity. @param scenes - Ordered scene prose. @returns An admitted body value. */
function body(chapterNumber: number, scenes: readonly { readonly sceneId: string; readonly text: string }[]): BodyOutput {
  return StageOutputSchemas.body.parse({ version: 1, inputRefs: [{ artifactId: INPUT_REF }], chapterNumber, scenes })
}

/** One ordinary scene: no AI-tone marker, and long enough for a chapter word budget. */
const SCENE_ONE = '林澜把湿透的灯罩翻过来，指尖摸到一圈盐渍，心里记下潮位比昨晚低了两寸。老周蹲在船头补网，头也不抬地说今夜还会有雾。'
const SCENE_TWO = '潮声退去以后，两个人把灯芯剪齐，重新点起航标。岸边的人看见灯光，才慢慢把缆绳收进舱里。'

describe('validatePolishedBody', () => {
  it('accepts a rewrite that keeps every scene, the cast and a comparable length', () => {
    const draft = body(1, [{ sceneId: 's1', text: `${SCENE_ONE}\n\n${SCENE_TWO}` }, { sceneId: 's2', text: SCENE_ONE }])
    const polished = body(1, [{ sceneId: 's1', text: `${SCENE_ONE.replace('说今夜还会有雾', '低声叹今夜还有雾')}\n\n${SCENE_TWO}` }, { sceneId: 's2', text: SCENE_ONE.replace('细细记下', '记下') }])
    const result = validatePolishedBody({ draft, polished, minChapterWords: 40, maxChapterWords: 5000, castNames: ['林澜', '老周'] })
    expect(result).toEqual({ ok: true, draftWords: expect.any(Number), polishedWords: expect.any(Number) })
    expect(result.ok).toBe(true)
    if (result.ok) expect(Math.abs(result.polishedWords - result.draftWords)).toBeLessThan(5)
  })

  it('rejects a changed chapter number, a dropped scene and a reordered scene in order', () => {
    const draft = body(1, [{ sceneId: 's1', text: SCENE_ONE }, { sceneId: 's2', text: SCENE_TWO }])
    const wrongChapter = validatePolishedBody({ draft, polished: body(2, [{ sceneId: 's1', text: SCENE_ONE }, { sceneId: 's2', text: SCENE_TWO }]), minChapterWords: 10, maxChapterWords: 5000 })
    expect(wrongChapter.ok).toBe(false)
    if (!wrongChapter.ok) {
      expect(wrongChapter.reasons.join('\n')).toContain('章节号')
      expect(wrongChapter.instruction).toContain('润色稿未通过宿主校验')
    }
    const dropped = validatePolishedBody({ draft, polished: body(1, [{ sceneId: 's1', text: SCENE_ONE }]), minChapterWords: 10, maxChapterWords: 5000 })
    expect(dropped.ok).toBe(false)
    if (!dropped.ok) expect(dropped.reasons.join('\n')).toContain('场景列表必须与通过的正文完全一致')
    const reordered = validatePolishedBody({ draft, polished: body(1, [{ sceneId: 's2', text: SCENE_TWO }, { sceneId: 's1', text: SCENE_ONE }]), minChapterWords: 10, maxChapterWords: 5000 })
    expect(reordered.ok).toBe(false)
    if (!reordered.ok) expect(reordered.instruction).toContain('s1, s2')
  })

  it('rejects a chapter outside the configured range or more than the allowed drift from the draft', () => {
    const draft = body(1, [{ sceneId: 's1', text: SCENE_ONE }])
    const short = validatePolishedBody({ draft, polished: draft, minChapterWords: 500, maxChapterWords: 5000 })
    expect(short.ok).toBe(false)
    if (!short.ok) expect(short.reasons.join('\n')).toContain('不在允许范围 500–5000 内')
    const grown = body(1, [{ sceneId: 's1', text: `${SCENE_ONE}${SCENE_ONE}${SCENE_ONE}${SCENE_ONE}${SCENE_ONE}${SCENE_ONE}` }])
    const drift = validatePolishedBody({ draft, polished: grown, minChapterWords: 10, maxChapterWords: 5000 })
    expect(drift.ok).toBe(false)
    if (!drift.ok) expect(drift.reasons.join('\n')).toContain(`超过允许的 ${Math.round(POLISH_WORD_DRIFT_RATIO * 100)}%`)
    // Within the range and within the drift: the same scene is admitted.
    const stable = body(1, [{ sceneId: 's1', text: `${SCENE_ONE}${SCENE_ONE.slice(0, 8)}` }])
    expect(validatePolishedBody({ draft, polished: stable, minChapterWords: 10, maxChapterWords: 5000 }).ok).toBe(true)
  })

  it('rejects a blank scene and a cast name the draft shows but the polish drops', () => {
    const draft = body(1, [{ sceneId: 's1', text: `${SCENE_ONE}\n\n${SCENE_TWO}` }])
    // A blank scene never reaches a model reply's admission, but the guardrail is a pure function and still names it.
    const blankReply = { ...draft, scenes: [{ sceneId: 's1', text: '   ' }] } as BodyOutput
    const blank = validatePolishedBody({ draft, polished: blankReply, minChapterWords: 10, maxChapterWords: 5000 })
    expect(blank.ok).toBe(false)
    if (!blank.ok) expect(blank.reasons.join('\n')).toContain('正文为空')
    const lost = validatePolishedBody({ draft, polished: body(1, [{ sceneId: 's1', text: SCENE_ONE.replace('老周', '他') }]), minChapterWords: 10, maxChapterWords: 5000, castNames: ['林澜', '老周'] })
    expect(lost.ok).toBe(false)
    if (!lost.ok) expect(lost.reasons.join('\n')).toContain('老周')
    // A cast name the draft never showed is not a regression, because polishing cannot lose what was not there.
    expect(validatePolishedBody({ draft, polished: draft, minChapterWords: 10, maxChapterWords: 5000, castNames: ['老周', '未出场的人'] }).ok).toBe(true)
  })

  it('rejects a rewrite that adds heavy AI-tone markers', () => {
    const draft = body(1, [{ sceneId: 's1', text: `${SCENE_ONE}${SCENE_TWO}` }])
    const rewritten = `${SCENE_ONE}——${SCENE_ONE}——${SCENE_TWO}——${SCENE_TWO}——`
    const polished = body(1, [{ sceneId: 's1', text: rewritten }])
    // The detector grades this rewrite heavy on narration Han characters; the draft has no marker at all.
    expect(scanAiTone(rewritten).some(marker => marker.grade === 'heavy')).toBe(true)
    const result = validatePolishedBody({ draft, polished, minChapterWords: 10, maxChapterWords: 5000 })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reasons.join('\n')).toContain('重度 AI 腔标记')
  })
})

/** The stage a child model request belongs to, read from the same TASK_DATA envelope the prompt carries. */
function stageOf(request: GenerateOptions): string | undefined {
  const marker = '\n\nTASK_DATA\n\n'
  const texts = request.messages.flatMap(message => message.content.flatMap(block => block.type === 'text' ? [block.text] : []))
  const text = texts.find(item => item.includes(marker))
  if (text === undefined) return undefined
  const bodyText = text.slice(text.indexOf(marker) + marker.length)
  const hosted = bodyText.indexOf('\n\nHOST_INPUTS\n\n')
  return (JSON.parse(hosted < 0 ? bodyText : bodyText.slice(0, hosted)) as { kind?: string }).kind
}

/** @param fixture - A completed happy-path fixture. @returns The manuscript's body candidates for chapter 1. */
function bodyCandidates(fixture: Awaited<ReturnType<typeof useWritingFixture>>) {
  return fixture.service.getManuscript(fixture.actor, fixture.novel.id).history.filter(candidate => candidate.target.kind === 'body' && candidate.target.chapterNumber === 1)
}

describe('the runner polish stage', () => {
  it('polishes a reviewed chapter through its own route before continuity and applies the polished prose', { timeout: 120_000 }, async () => {
    const fixture = await useWritingFixture({ executionLimits: { researchEnabled: false,
      writingModel: normalizeWritingModel({ polish: { provider: 'stage-fixture', model: 'polish-model' } }), stageReasoningEffort: { polish: 'high' } } })
    // The fixture leaves polish off, so this also proves the one-call override: the run captures the stage it was given.
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1, polishEnabled: true }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    expect(outcome.value.executionLimits.polishEnabled).toBe(true)
    // The polish stage really ran, at the configured route and effort, once, after the body review.
    const keys = outcome.value.attempts.map(attempt => attempt.key)
    expect(keys).toContain('polish/1/candidate/0')
    const polishRequests = fixture.childRequests.filter(request => stageOf(request) === 'polish')
    expect(polishRequests.length).toBe(1)
    expect(polishRequests[0]?.model).toBe('polish-model')
    expect(polishRequests[0]?.reasoningEffort).toBe('high')
    // Continuity extracted its facts from the polished prose, and the applied body is the polished artifact.
    const continuityStages = [...fixture.stages.values()].filter(stage => stage.kind === 'continuity')
    expect(continuityStages.length).toBeGreaterThan(0)
    expect(continuityStages.every(stage => [...stage.sources.values()].some(source => source.kind === 'body' && source.text.includes(POLISH_MARKER)))).toBe(true)
    const applied = fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters.find(chapter => chapter.chapterNumber === 1)
    if (applied === undefined) throw new Error('chapter 1 was not applied')
    expect(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: applied.body.id }).text).toContain(POLISH_MARKER)
    // The pre-polish draft stays in manuscript history; only the polished version is applied.
    const bodies = bodyCandidates(fixture)
    expect(bodies).toHaveLength(2)
    expect(bodies.filter(candidate => candidate.artifact.id === applied.body.id)).toHaveLength(1)
    expect(bodies.some(candidate => candidate.artifact.id === applied.body.id)).toBe(true)
    const draft = bodies.find(candidate => candidate.artifact.id !== applied.body.id)
    if (draft === undefined) throw new Error('the approved draft was not preserved in manuscript history')
    expect(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: draft.artifact.id }).text).not.toContain(POLISH_MARKER)
    // Live progress reported the real polish chapter state and its exact Chinese step label.
    const progress = fixture.parent.session.ownEvents()
      .filter(event => (event.type as string) === RUN_PROGRESS_RECORD_TYPE)
      .flatMap(event => {
        const value = (event.data as { readonly progress?: { readonly chapters?: readonly { readonly chapterNumber: number; readonly status: string; readonly stepLabel?: string }[]; readonly activeSteps?: readonly { readonly label: string }[] } }).progress
        return value === undefined ? [] : [value]
      })
    expect(progress.some(value => value.chapters?.some(chapter => chapter.chapterNumber === 1 && chapter.status === 'polish' && chapter.stepLabel === '第1章正文润色'))).toBe(true)
    expect(progress.some(value => value.activeSteps?.some(step => step.label === '第1章正文润色'))).toBe(true)
  })

  it('retries one guardrail violation under candidate/1 with the exact host instruction and applies the repair', { timeout: 120_000 }, async () => {
    let polishReplies = 0
    const fixture = await useWritingFixture({ executionLimits: { polishEnabled: true, researchEnabled: false }, intervene(stage, output) {
      if (stage.kind !== 'polish') return output
      polishReplies += 1
      // The first reply keeps a well-formed scene but loses the approved scene identity; the second reply is clean.
      return polishReplies === 1 ? { ...output, scenes: (output as { scenes: { sceneId: string; text: string }[] }).scenes.map(scene => ({ ...scene, sceneId: 'invented-scene' })) } : output
    } })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    expect(outcome.value.attempts.map(attempt => attempt.key)).toEqual(expect.arrayContaining(['polish/1/candidate/0', 'polish/1/candidate/1']))
    const polishStages = [...fixture.stages.values()].filter(stage => stage.kind === 'polish')
    expect(polishStages).toHaveLength(2)
    expect(polishStages[0]?.task?.validationError ?? null).toBeNull()
    expect(polishStages[1]?.task?.validationError).toContain('润色稿未通过宿主校验')
    expect(polishStages[1]?.task?.validationError).toContain('invented-scene')
    const applied = fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters.find(chapter => chapter.chapterNumber === 1)
    if (applied === undefined) throw new Error('chapter 1 was not applied')
    expect(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: applied.body.id }).text).toContain(POLISH_MARKER)
    expect(outcome.value.attempts.find(attempt => attempt.key === 'polish/1/candidate/0')?.status).toBe('succeeded')
  })

  it('falls back to the approved draft when the guardrail rejects both polish replies', { timeout: 120_000 }, async () => {
    const fixture = await useWritingFixture({ executionLimits: { polishEnabled: true, researchEnabled: false }, intervene(stage, output) {
      if (stage.kind !== 'polish') return output
      return { ...output, scenes: (output as { scenes: { sceneId: string; text: string }[] }).scenes.map(scene => ({ ...scene, sceneId: 'invented-scene' })) }
    } })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    expect(outcome.value.error).toBeNull()
    expect([...fixture.stages.values()].filter(stage => stage.kind === 'polish')).toHaveLength(2)
    const applied = fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters.find(chapter => chapter.chapterNumber === 1)
    if (applied === undefined) throw new Error('the chapter was lost when polish failed')
    expect(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: applied.body.id }).text).not.toContain(POLISH_MARKER)
    // Only the approved draft exists: a rejected polish reply is never published as a body candidate.
    expect(bodyCandidates(fixture)).toHaveLength(1)
  })

  it('falls back to the approved draft when the polish child fails, and the run still completes', { timeout: 120_000 }, async () => {
    const fixture = await useWritingFixture({ executionLimits: { polishEnabled: true, researchEnabled: false }, injectFinish(stage) {
      if (stage.kind !== 'polish') return undefined
      return { kind: 'error', failure: { code: 'UNKNOWN', message: 'Fixture-injected polish failure.' } }
    } })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status).toBe('completed')
    const polishAttempts = outcome.value.attempts.filter(attempt => attempt.key.startsWith('polish/1/'))
    expect(polishAttempts).toHaveLength(1)
    // The failed polish attempt stays visible in run history instead of being hidden behind a success flag.
    expect(['failed', 'unknown']).toContain(polishAttempts[0]?.status)
    const applied = fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters.find(chapter => chapter.chapterNumber === 1)
    if (applied === undefined) throw new Error('the chapter was lost when the polish child failed')
    expect(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: applied.body.id }).text).not.toContain(POLISH_MARKER)
  })

  it('skips polish completely when the run switched it off or a stored run never recorded it', { timeout: 120_000 }, async () => {
    const off = await useWritingFixture({ executionLimits: { polishEnabled: false, researchEnabled: false } })
    const first = await off.run(exec => off.runner.start(exec, { ...off.input, chapterCount: 1, throughChapter: 1 }))
    if (first.status === 'rejected') throw first.reason
    expect(first.value.status).toBe('completed')
    expect(first.value.attempts.some(attempt => attempt.key.startsWith('polish/'))).toBe(false)
    expect([...off.stages.values()].some(stage => stage.kind === 'polish')).toBe(false)

    // A stored run from before the sixth stage has no polishEnabled field, so an upgrade keeps its original pipeline.
    const legacy = await useWritingFixture({ executionLimits: { researchEnabled: false } })
    const { polishEnabled: _stored, ...archived } = legacy.runner.limits
    const begun = await legacy.runs.begin(legacy.actor, {
      ...legacy.input, chapterCount: 1, throughChapter: 1, revision: null, executionLimits: archived,
      serviceLimits: { ...legacy.service.limits, ...legacy.service.researchLimits },
    })
    expect(begun.executionLimits).not.toHaveProperty('polishEnabled')
    const stopped = await legacy.runs.finish(legacy.actor, begun.id, 'stopped', 'Stopped before native work.')
    const resumed = await legacy.run(exec => legacy.runner.resume(exec, stopped.id, false))
    if (resumed.status === 'rejected') throw resumed.reason
    expect(resumed.value.status).toBe('completed')
    expect(resumed.value.executionLimits).not.toHaveProperty('polishEnabled')
    expect(resumed.value.attempts.some(attempt => attempt.key.startsWith('polish/'))).toBe(false)
    expect([...legacy.stages.values()].some(stage => stage.kind === 'polish')).toBe(false)
  })
})

/** A body pair used by the type-level smoke test below: the guardrail input stays readonly and exactly typed. */
const typedInput: PolishGuardrailInput = { draft: body(1, [{ sceneId: 's1', text: SCENE_ONE }]), polished: body(1, [{ sceneId: 's1', text: SCENE_ONE }]), minChapterWords: 10, maxChapterWords: 5000 }
it('keeps the guardrail input public and readonly', () => {
  expect(validatePolishedBody(typedInput).ok).toBe(true)
})
