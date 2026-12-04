/** Settings batch width is unchanged; these tests cover the three-request flow and snapshot reuse. */
import { expect, it } from 'vitest'
import { parseRequestId } from '../src/contracts.ts'
import { estimateSettingsBatchBytes, parseSettingsBatch, parseSettingsConsistency, planSettingsBatches, SETTINGS_BATCH_DEGRADE } from '../src/settings-batch.ts'
import { settingsCatalog } from '../src/settings-catalog.ts'
import { StageDeliveries } from '../src/stage-deliveries.ts'
import { WritingRunner } from '../src/writing-runner.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

const kinds = new Map(settingsCatalog.map(item => [item.code, item.kind]))
const body = '本书是一部发生在虚构雾港的悬疑冒险小说。'

it('keeps one batch when the estimate fits and splits into fours when it does not', () => {
  const codes = ['a1', 'a2', 'a3', 'a4', 'a5', 'e1']
  expect(estimateSettingsBatchBytes(codes)).toBeGreaterThan(10_000)
  expect(planSettingsBatches(codes, estimateSettingsBatchBytes(codes))).toEqual([codes])
  expect(planSettingsBatches(codes, estimateSettingsBatchBytes(codes) - 1)).toEqual([codes.slice(0, SETTINGS_BATCH_DEGRADE), codes.slice(SETTINGS_BATCH_DEGRADE)])
})

it('rejects a batch over maxOutputBytes, a missing code, and a consistency quote that is not in the body', () => {
  const value = { dimensions: [{ code: 'a1', body }] }
  expect(() => parseSettingsBatch(value, { codes: ['a1'], maxOutputBytes: 8, kinds })).toThrow(/above maxOutputBytes 8/)
  expect(() => parseSettingsBatch({ dimensions: [{ code: 'a1', body }] }, { codes: ['a1', 'a2'], maxOutputBytes: 100_000, kinds })).toThrow(/missing a2/)
  expect(() => parseSettingsConsistency({ issues: [{ dimension: 'a1', kind: 'conflict', quote: '并不存在' }] }, { codes: ['a1'], bodies: new Map([['a1', body]]), maxOutputBytes: 100_000 })).toThrow(/does not occur in a1/)
})

it('asks for a second draft only when settingsCandidateCount is above 1', async () => {
  const fixture = await useWritingFixture({ executionLimits: { settingsCandidateCount: 2 } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(outcome.value.attempts.filter(item => item.key.startsWith('settings/batch/a1/draft')).map(item => item.key).sort()).toEqual(['settings/batch/a1/draft', 'settings/batch/a1/draft/candidate/1'])
  expect(outcome.value.attempts.some(item => item.key.startsWith('settings/repair/'))).toBe(false)
}, 120_000)

it('repairs only the dimension named by the consistency review', async () => {
  const fixture = await useWritingFixture({ intervene(stage, output) {
    if (stage.task?.batch !== 'consistency' || stage.task.validationError != null) return output
    return { issues: [{ dimension: 'a1', kind: 'gap', quote: body }] }
  } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, settingsRoots: ['a2'], chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  const repair = [...fixture.stages.values()].find(stage => stage.task?.batch === 'repair')
  expect(repair?.task?.codes).toEqual(['a1'])
  expect(outcome.value.attempts.some(item => item.key === 'settings/repair/a1')).toBe(true)
}, 120_000)

it('skips settings when the brief text and roots match a snapshot, and runs them again after one changed character', async () => {
  const fixture = await useWritingFixture({ backend: 'sqlite' })
  const first = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (first.status === 'rejected') throw first.reason
  expect(first.value.status).toBe('completed')
  const snapshot = fixture.service.findSettingsSnapshot(fixture.actor, fixture.novel.id, fixture.novel.brief.id, ['a1'])
  expect(snapshot?.artifactId).toBeDefined()
  const again = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, requestId: parseRequestId('writing-fixture-again'), chapterCount: 1, throughChapter: 1 }))
  if (again.status === 'rejected') throw again.reason
  expect(again.value.status).toBe('completed')
  expect(again.value.attempts.some(item => item.key.startsWith('settings/'))).toBe(false)
  const original = fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: fixture.novel.brief.id }).text
  const changed = await fixture.service.saveBrief(fixture.actor, { novelId: fixture.novel.id, requestId: parseRequestId('brief-one-character'), expectedRevision: fixture.service.getNovel(fixture.actor, fixture.novel.id).revision, text: `${original}。` })
  const third = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, briefArtifactId: changed.brief.id, requestId: parseRequestId('writing-after-brief'), mode: 'update', chapterCount: 1, throughChapter: 1 }))
  if (third.status === 'rejected') throw third.reason
  expect(third.value.status).toBe('completed')
  expect(third.value.attempts.some(item => item.key === 'settings/batch/a1/draft')).toBe(true)
  expect(fixture.service.findSettingsSnapshot(fixture.actor, fixture.novel.id, fixture.novel.brief.id, ['a1'])?.artifactId).toBe(snapshot?.artifactId)
  expect(fixture.service.findSettingsSnapshot(fixture.actor, fixture.novel.id, changed.brief.id, ['a1'])?.artifactId).not.toBe(snapshot?.artifactId)
}, 180_000)

it('does not reuse a snapshot when reuseSettingsSnapshot is off, even if the brief text is unchanged', async () => {
  const fixture = await useWritingFixture()
  const first = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (first.status === 'rejected') throw first.reason
  const text = fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: fixture.novel.brief.id }).text
  const same = await fixture.service.saveBrief(fixture.actor, { novelId: fixture.novel.id, requestId: parseRequestId('brief-same-text'), expectedRevision: 1, text })
  expect(same.brief.id).not.toBe(fixture.novel.brief.id)
  const runner = new WritingRunner(fixture.ctx, fixture.service, fixture.runs, fixture.runner.limits, new StageDeliveries(fixture.ctx, fixture.service, fixture.runs, '.dsh-story'), { allowIncompleteSettings: true, reuseSettingsSnapshot: false })
  const outcome = await fixture.run(exec => runner.start(exec, { ...fixture.input, briefArtifactId: same.brief.id, requestId: parseRequestId('writing-flag-off'), mode: 'update', chapterCount: 1, throughChapter: 1 }))
  await runner.close()
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(outcome.value.attempts.some(item => item.key === 'settings/batch/a1/draft')).toBe(true)
}, 180_000)

/** The complete TASK_DATA.task object a model saw, including keys the fixture's shared task schema does not model. */
function taskOf(stage: WritingFixtureStage): Record<string, unknown> {
  return JSON.parse((stage.data as { task: string }).task) as Record<string, unknown>
}
/** @param stage - One settings child. @returns The requirement sentences the host sent with it. */
function requirementsOf(stage: WritingFixtureStage): readonly string[] {
  return (stage.data as { requirements: readonly string[] }).requirements
}
/** @param fixture - A writing fixture after its run. @returns Every settings child, draft, consistency review and repair. */
function settingsStages(fixture: Awaited<ReturnType<typeof useWritingFixture>>): WritingFixtureStage[] {
  return [...fixture.stages.values()].filter(stage => stage.data.kind === 'settings')
}
/** The version-20 settings requirements, frozen so a later version cannot rewrite a resumed prompt. */
const V20_DRAFT = 'This is the dimension-batch draft. Return only {"dimensions":[{"code":"code","body":"markdown"}]} with one body for every code in task.codes, and no other code. body is reader-facing Markdown for that dimension. The host binds inputRefs; do not include them.'
const V20_CONSISTENCY = 'This is the cross-dimension consistency review, not generation. Return only {"issues":[{"dimension":"code","kind":"conflict|gap","quote":"exact excerpt"}]}. Name only conflicts and gaps. Quote an exact excerpt of that dimension body. Return {"issues":[]} when nothing conflicts and nothing is missing. Do not score style.'
const V20_REPAIR = 'This is the targeted settings repair. Return only {"dimensions":[{"code":"code","body":"markdown"}]} for task.codes, the dimensions named by the consistency review. Do not return any other dimension. The host binds inputRefs; do not include them.'
/** The version-21 additions. Every one is appended to the untouched version-20 sentence above. */
const V21_DRAFT = `${V20_DRAFT} Every dimension code in task.codes has its authoritative Chinese name, kind, and dependsOn in task.catalog. Write each body strictly for that exact catalog name and role (never substitute another topic or swap codes).`
const V21_CONSISTENCY = `${V20_CONSISTENCY} Verify each dimension against its exact catalog name and role in task.catalog; flag any dimension whose content drifted to an unrelated topic as a conflict or gap.`
const V21_REPAIR = `${V20_REPAIR} Write each repaired body strictly for its exact catalog name and role in task.catalog.`

it('names every dimension in task.catalog for a version-21 settings draft, consistency review and repair', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture({ intervene(stage, output) {
    // Only the version-21 consistency review carries the catalog; name g1 as a gap so the repair prompt is exercised.
    if (stage.task?.batch !== 'consistency' || !stage.prompt.includes('task.catalog')) return output
    return { issues: [{ dimension: 'g1', kind: 'gap', quote: body }] }
  } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, settingsRoots: ['g2'], chapterCount: 1, fromChapter: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(outcome.value.promptVersion).toBe(21)
  const stages = settingsStages(fixture)
  const draft = stages.find(stage => taskOf(stage).batch === 'draft')
  const consistency = stages.find(stage => taskOf(stage).batch === 'consistency')
  const repair = stages.find(stage => taskOf(stage).batch === 'repair')
  if (draft === undefined || consistency === undefined || repair === undefined) throw new Error('The version-21 settings flow did not run all three batch stages')

  expect(taskOf(draft).catalog).toEqual([
    { code: 'a1', name: '类型 / 题材', kind: 'enum_single', dependsOn: [] },
    { code: 'a2', name: '流派 / 子类型', kind: 'enum_multi', dependsOn: ['a1'] },
    { code: 'e1', name: '主角设定', kind: 'llm_free', dependsOn: ['a1', 'a2'] },
    { code: 'g1', name: '金手指', kind: 'llm_free', dependsOn: ['a1', 'a2'] },
    { code: 'g2', name: '主线', kind: 'llm_free', dependsOn: ['a1', 'g1', 'e1'] },
  ])
  expect(requirementsOf(draft)).toContain(V21_DRAFT)

  expect(taskOf(consistency).codes).toEqual(['a1', 'a2', 'e1', 'g1', 'g2'])
  expect((taskOf(consistency).catalog as unknown[]).length).toBe(5)
  expect(requirementsOf(consistency)).toContain(V21_CONSISTENCY)

  expect(taskOf(repair).codes).toEqual(['g1'])
  expect(taskOf(repair).catalog).toEqual([{ code: 'g1', name: '金手指', kind: 'llm_free', dependsOn: ['a1', 'a2'] }])
  expect(requirementsOf(repair)).toContain(V21_REPAIR)
})

it('keeps the version-20 settings batch prompt byte-identical, with no task.catalog', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture()
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, settingsRoots: ['g2'], chapterCount: 1, fromChapter: 1, throughChapter: 1, promptVersion: 20 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(outcome.value.promptVersion).toBe(20)
  const stages = settingsStages(fixture)
  const draft = stages.find(stage => taskOf(stage).batch === 'draft')
  const consistency = stages.find(stage => taskOf(stage).batch === 'consistency')
  if (draft === undefined || consistency === undefined) throw new Error('The version-20 settings flow did not run both batch stages')
  expect(taskOf(draft)).not.toHaveProperty('catalog')
  expect(taskOf(consistency)).not.toHaveProperty('catalog')
  expect(requirementsOf(draft)).toContain(V20_DRAFT)
  expect(requirementsOf(consistency)).toContain(V20_CONSISTENCY)
  for (const stage of [draft, consistency]) expect(requirementsOf(stage).some(item => item.includes('task.catalog'))).toBe(false)
})
