/**
 * Tiered long-form continuity memory and the host input-only research fast-path.
 *
 * The memory cases prove that irreversible chapter-1 facts survive any chapter count while a distant archive stays
 * inside its character budget. The runner cases prove that an input-only planning decision records valid plan and
 * evidence artifacts without a research execution child, and that an external-required decision keeps that child.
 */
import { describe, expect, it } from 'vitest'
import {
  assembleTieredMemory, DEFAULT_ARCHIVE_CHARS, DEFAULT_RECENT_CHAPTERS, isHardContract, MAX_ARCHIVE_LINE_CHARS,
  type TieredMemorySnapshot,
} from '../src/memory-budget.ts'
import { parseRequestId } from '../src/contracts.ts'
import { researchNecessity } from '../src/research-planning.ts'
import { researchEvidenceContentSchema } from '../src/research.ts'
import { synthesizeInputOnlyResearch } from '../src/research-stage.ts'
import { testResearchLimits } from './support/storage.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

/** One fixture chapter of a 25-chapter history, sized like a real snapshot: several characters, bridges and carried hooks. */
function longNovel(): TieredMemorySnapshot[] {
  return Array.from({ length: 25 }, (_, index) => {
    const chapterNumber = index + 1
    return {
      chapterNumber,
      characterStatus: [
        { name: '林澜', status: chapterNumber === 1 ? '林澜的师父已阵亡，凶手仍在雾港。' : `林澜守灯到第${chapterNumber}夜，仍在核对第${chapterNumber}处航标的潮汐与灯号记录。` },
        { name: '沈舟', status: chapterNumber === 12 ? '沈舟觉醒血脉，真实身份暴露在船队面前。' : `沈舟在第${chapterNumber}章清点船队货单，记下第${chapterNumber}笔可疑的补给账目。` },
        { name: '阿桅', status: `阿桅守在东堤，向林澜报告第${chapterNumber}次夜潮的灯影位置和码头旧账。` },
      ],
      unrecoveredForeshadowing: chapterNumber === 1 ? [{ note: '失踪船队的真相尚未查明。' }]
        : chapterNumber === 25 ? [{ note: '灯塔下的密道尚未开启。' }]
        : [{ note: `第${chapterNumber}章留下的疑问：失踪船队的第${chapterNumber}份航海日志尚未找到。` }],
      usedPlotBridges: [{ note: `查明第${chapterNumber}处航标。` }, { note: `船队在第${chapterNumber}夜补给了淡水与灯油。` }],
    }
  })
}

function chapterLines(lines: readonly string[]): number[] {
  return lines.map(line => Number(/^第(\d+)章/u.exec(line)?.[1]))
}

describe('tiered continuity memory', () => {
  it('keeps chapter-1 contracts and unresolved hooks across 25 chapters while the archive stays inside its budget', () => {
    const memory = assembleTieredMemory(longNovel())
    expect(DEFAULT_RECENT_CHAPTERS).toBe(3)
    expect(DEFAULT_ARCHIVE_CHARS).toBe(1400)
    // L0 is permanent: a chapter-1 death, a chapter-12 realm milestone and every unresolved hook survive.
    expect(memory.l0Contracts).toContain('第1章 契约：林澜 — 林澜的师父已阵亡，凶手仍在雾港。')
    expect(memory.l0Contracts).toContain('第1章 悬念：失踪船队的真相尚未查明。')
    expect(memory.l0Contracts).toContain('第12章 契约：沈舟 — 沈舟觉醒血脉，真实身份暴露在船队面前。')
    expect(memory.l0Contracts).toContain('第25章 悬念：灯塔下的密道尚未开启。')
    // L1 is the last three chapters verbatim: three statuses, two bridges and one hook each, chapter 22 excluded.
    expect(chapterLines(memory.l1Recent)).toEqual([23, 23, 23, 23, 23, 23, 24, 24, 24, 24, 24, 24, 25, 25, 25, 25, 25, 25])
    expect(memory.l1Recent).toContain('第23章 人物：林澜 — 林澜守灯到第23夜，仍在核对第23处航标的潮汐与灯号记录。')
    expect(memory.l1Recent).toContain('第25章 人物：林澜 — 林澜守灯到第25夜，仍在核对第25处航标的潮汐与灯号记录。')
    expect(memory.l1Recent).toContain('第25章 承接：查明第25处航标。')
    expect(memory.l1Recent).toContain('第25章 悬念：灯塔下的密道尚未开启。')
    // L2 holds only older chapters, bounded by the default budget.
    expect(memory.l2Distant.length).toBeGreaterThan(0)
    expect(chapterLines(memory.l2Distant).every(chapter => chapter <= 22)).toBe(true)
    expect([...memory.l2Distant.join('\n')].length).toBeLessThanOrEqual(DEFAULT_ARCHIVE_CHARS)
    expect(memory.l2Distant.every(line => [...line].length <= MAX_ARCHIVE_LINE_CHARS)).toBe(true)
    // The rendered brief carries every tier, and compaction measurably saves characters.
    expect(memory.renderedBrief).toContain('【不可违逆契约】')
    expect(memory.renderedBrief).toContain('【近期承接 第23–25章】')
    expect(memory.renderedBrief).toContain('【远景档案 第1–22章 · 压缩】')
    expect(memory.renderedBrief).toContain('第1章 悬念：失踪船队的真相尚未查明。')
    expect(memory.stats.compactChars).toBe([...memory.renderedBrief].length)
    expect(memory.stats.rawChars).toBeGreaterThan(memory.stats.compactChars)
    expect(memory.stats.savedRatio).toBeGreaterThan(0)
  })

  it('never evicts a contract when the archive budget is zero or tiny', () => {
    const none = assembleTieredMemory(longNovel(), { maxChars: 0 })
    expect(none.l2Distant).toEqual([])
    expect(none.l0Contracts).toEqual(assembleTieredMemory(longNovel()).l0Contracts)
    expect(none.renderedBrief).not.toContain('【远景档案')
    const tiny = assembleTieredMemory(longNovel(), { maxChars: 60 })
    expect(tiny.l2Distant.length).toBe(1)
    expect([...tiny.l2Distant[0]!].length).toBeLessThanOrEqual(60)
    expect(tiny.l0Contracts).toEqual(none.l0Contracts)
  })

  it('ranks distant milestones by the current chapter cast and keywords inside the configured budget', () => {
    const snapshots: TieredMemorySnapshot[] = Array.from({ length: 10 }, (_, index) => {
      const chapterNumber = index + 1
      const keyword = chapterNumber === 5 ? '航标图的缺页' : chapterNumber === 2 ? '沈舟归还旧账' : `第${chapterNumber}段过场`
      return {
        chapterNumber,
        characterStatus: [{ name: chapterNumber === 4 ? '沈舟' : '林澜', status: `第${chapterNumber}章状态。` }],
        unrecoveredForeshadowing: [],
        usedPlotBridges: [{ note: `${keyword}得到处理。` }],
      }
    })
    // Chapters 1–7 are distant; only the two relevant ones fit a one-line-per-chapter budget.
    const memory = assembleTieredMemory(snapshots, { recentChapters: 3, maxChars: 20, cast: ['沈舟'], keywords: ['航标图的缺页'] })
    expect(memory.l2Distant).toHaveLength(1)
    expect(memory.l2Distant[0]).toContain('航标图的缺页')
    const wider = assembleTieredMemory(snapshots, { recentChapters: 3, maxChars: 200, cast: ['沈舟'], keywords: ['航标图的缺页'] })
    expect(wider.l2Distant.length).toBeGreaterThan(1)
    expect(wider.l2Distant[0]).toContain('航标图的缺页')
    expect(wider.l2Distant[1]).toContain('沈舟')
  })

  it('returns empty tiers for no snapshots and refuses invalid bounds', () => {
    expect(assembleTieredMemory([])).toEqual({ l0Contracts: [], l1Recent: [], l2Distant: [], renderedBrief: '', stats: { rawChars: 0, compactChars: 0, savedRatio: 0 } })
    expect(() => assembleTieredMemory([], { recentChapters: 0 })).toThrow('recentChapters must be a positive integer')
    expect(() => assembleTieredMemory([], { recentChapters: 1.5 })).toThrow('recentChapters must be a positive integer')
    expect(() => assembleTieredMemory([], { maxChars: -1 })).toThrow('maxChars must be a nonnegative integer')
    expect(() => assembleTieredMemory([{ ...longNovel()[0]!, chapterNumber: 0 }])).toThrow('must name a positive chapter number')
    expect(isHardContract('师父已阵亡')).toBe(true)
    expect(isHardContract('沈舟觉醒血脉')).toBe(true)
    expect(isHardContract('答应替船队带信')).toBe(true)
    expect(isHardContract('林澜守灯到第9夜')).toBe(false)
  })
})

describe('input-only research fast-path', () => {
  const decision = researchNecessity({
    mode: 'input-only', reason: 'The premise already decides this fictional output.',
    questions: [
      { id: 'motive', kind: 'creative', question: '守灯人为何留下？', reason: '由作者决定。' },
      { id: 'place', kind: 'internal', question: '守在哪里？', reason: '创作简报已给出地点。' },
    ],
    externalRequirements: [],
  }, testResearchLimits)

  it('synthesizes one adequate not-needed finding per frozen question without external evidence', () => {
    const synthesis = synthesizeInputOnlyResearch({ questions: decision.questions }, decision, testResearchLimits)
    expect(synthesis.outcome).toBe('not-needed')
    expect(synthesis.questions.map(question => question.id)).toEqual(['motive', 'place'])
    expect(synthesis.findings.map(finding => finding.questionId)).toEqual(['motive', 'place'])
    expect(synthesis.findings.every(finding => finding.adequate && finding.callIds.length === 0 && finding.selections.length === 0 && finding.conclusion.trim().length > 0)).toBe(true)
  })

  it('refuses an external-required decision and a question scope that differs from the frozen plan', () => {
    const external = researchNecessity({
      mode: 'external-required', reason: 'A real navigation fact is missing.',
      questions: [{ id: 'light', kind: 'external', question: 'What does the light signal?', reason: 'Real evidence is required.' }],
      externalRequirements: [{ questionId: 'light', outputDecision: 'Describe the real signal.', missingFact: 'Its timing.' }],
    }, testResearchLimits)
    expect(() => synthesizeInputOnlyResearch({ questions: external.questions }, external, testResearchLimits)).toThrow('Input-only research requires a planning decision with no external question')
    expect(() => synthesizeInputOnlyResearch({ questions: decision.questions.slice(0, 1) }, decision, testResearchLimits)).toThrow('must record the exact frozen planning questions')
  })

  function researchStages(fixture: Awaited<ReturnType<typeof useWritingFixture>>): WritingFixtureStage[] {
    return [...fixture.stages.values()].filter(stage => stage.kind === 'research')
  }

  it('records valid plan and evidence artifacts for an input-only decision and spawns no research execution child', async () => {
    const fixture = await useWritingFixture({ maxReadChars: 8192 })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
    // No execution child: the planner decided every question is supplied or fictional.
    expect(researchStages(fixture)).toEqual([])
    expect(outcome.value.attempts.some(attempt => attempt.key.endsWith('/research'))).toBe(false)
    expect([...fixture.stages.values()].filter(stage => stage.kind === 'research-planning').length).toBeGreaterThan(0)
    const plans = fixture.service.listResearch(fixture.actor, fixture.novel.id)
    expect(plans.length).toBeGreaterThan(0)
    for (const plan of plans) {
      expect(plan.outcome).toBe('not-needed')
      expect(plan.reservedCalls).toEqual([])
      expect(plan.sessionId).toBe(fixture.parent.session.id)
      expect(plan.result).not.toBeNull()
      const planArtifact = fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: plan.plan.id })
      expect(planArtifact.kind).toBe('research-plan')
      expect(JSON.parse(planArtifact.text)).toMatchObject({ version: 1, questions: plan.questions })
      const evidence = researchEvidenceContentSchema.parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: plan.result!.id }).text))
      expect(evidence).toMatchObject({ version: 3, outcome: 'not-needed', observations: [] })
      if (evidence.version !== 3) throw new Error('Host-recorded input-only evidence must be version 3')
      expect(evidence.findings.map(finding => finding.questionId)).toEqual(plan.questions.map(question => question.id))
      expect(evidence.findings.every(finding => finding.outcome === 'not-needed' && finding.adequate
        && finding.callIds.length === 0 && finding.selections.length === 0 && finding.conclusion.trim().length > 0)).toBe(true)
      // Every frozen question is internal or creative, so no external evidence was invented.
      expect(plan.questions.every(question => question.kind !== 'external')).toBe(true)
    }
  })

  it('adds the compact memory brief to chapter-2 stages while keeping the declared snapshot inputs', { timeout: 120_000 }, async () => {
    const fixture = await useWritingFixture({ maxReadChars: 8192 })
    const first = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 2, throughChapter: 1 }))
    if (first.status === 'rejected') throw first.reason
    expect(first.value.status, first.value.error ?? '').toBe('completed')
    // A separate run continues at chapter 2, so both the outline and the body read the chapter-1 snapshot.
    const second = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 2, fromChapter: 2, throughChapter: 2, requestId: parseRequestId('memory-chapter-two') }))
    if (second.status === 'rejected') throw second.reason
    expect(second.value.status, second.value.error ?? '').toBe('completed')
    // The status line is the reviewed chapter-1 snapshot value, so the brief is built from the real applied history.
    const line = '第1章 人物：林澜 — 已完成第1处航标的核查，仍在雾港与同伴守灯。'
    const stages = [...fixture.stages.values()]
    const outline = stages.find(stage => stage.kind === 'chapter-outline' && stage.task?.chapterNumber === 2)
    expect(outline?.prompt).toContain('memoryBrief')
    expect(outline?.prompt).toContain(line)
    // The declared continuity-snapshot input is still read in full; the brief compresses it, it does not replace it.
    expect([...outline?.sources.values() ?? []].some(source => source.kind === 'continuity-snapshot')).toBe(true)
    const body = stages.find(stage => stage.kind === 'body' && stage.task?.chapterNumber === 2)
    expect(body?.prompt).toContain('## 跨章长期记忆')
    expect(body?.prompt).toContain(line)
    // The exact snapshot artifact is still served beside the brief, so a declared input is never replaced by the summary.
    expect(body?.prompt).toContain('"characterStatus"')
  })

  it('keeps the full external research execution when the planning decision requires one', async () => {
    const fixture = await useWritingFixture({ maxReadChars: 8192, researchPlanning: 'external-required' })
    const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
    if (outcome.status === 'rejected') throw outcome.reason
    expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
    // The external decision still runs the native execution child, which performs the recorded web_search.
    expect(researchStages(fixture).length).toBeGreaterThan(0)
    expect(outcome.value.attempts.some(attempt => attempt.key.endsWith('/research') && attempt.status === 'succeeded')).toBe(true)
    expect(fixture.childRequests.some(request => request.messages.some(message => message.content.some(block => block.type === 'text' && block.text.includes('Perform one bounded research stage'))))).toBe(true)
    const externalPlans = fixture.service.listResearch(fixture.actor, fixture.novel.id).filter(plan => plan.questions.some(question => question.kind === 'external'))
    expect(externalPlans.length).toBeGreaterThan(0)
    for (const plan of externalPlans) {
      expect(plan.outcome).toBe('succeeded')
      expect(plan.sessionId).not.toBe(fixture.parent.session.id)
      expect(plan.reservedCalls).toEqual([expect.objectContaining({ name: 'web_search' })])
      const evidence = researchEvidenceContentSchema.parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: plan.result!.id }).text))
      expect(evidence).toMatchObject({ version: 3, outcome: 'succeeded' })
      if (evidence.version !== 3) throw new Error('Admitted external research must be version-3 evidence')
      expect(evidence.observations).toEqual([expect.objectContaining({ name: 'web_search', status: 'succeeded', sources: [expect.objectContaining({ eligibility: 'usable', retention: 'selected' })] })])
      const external = evidence.findings.find(finding => finding.questionId === 'fixture-external')
      expect(external).toMatchObject({ outcome: 'succeeded', adequate: true, callIds: [plan.reservedCalls[0]!.callId] })
      expect(external?.selections).toEqual([expect.objectContaining({ callId: plan.reservedCalls[0]!.callId, sourceIndex: 0, offset: 0 })])
    }
  })
})
