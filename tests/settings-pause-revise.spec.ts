/**
 * Settings approval pause, and a story_revise made while that pause is open.
 *
 * A write run with `all` stops after settings, the book outline and the chapter outlines. Revising a dimension
 * during the settings pause must not reuse the first-pass collection key: a leaf revision reassembles the collection,
 * and an upstream revision refreshes the stale descendants, then the resumed run plans the book from the new settings.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import * as Story from '../src/index.ts'
import { parseRequestId, type ArtifactId } from '../src/contracts.ts'
import { pausePolicyIncludes } from '../src/outline-pause.ts'
import { PACING_PRESET_WORD_RANGES } from '../src/pacing-preset.ts'
import type { RunExecutionLimits, WritingRun } from '../src/run-store.ts'
import { effectiveOutlinePause, effectivePacingPreset } from '../src/writing-runner.ts'
import { useWritingFixture, type WritingFixtureStage } from './support/writing-fixture.ts'

type Fixture = Awaited<ReturnType<typeof useWritingFixture>>

function fulfilled<T>(outcome: PromiseSettledResult<T>): T {
  if (outcome.status === 'rejected') throw outcome.reason
  return outcome.value
}

async function archiveHtml(fixture: Fixture): Promise<string> {
  const directory = join(fixture.root, '.dsh-story', fixture.novel.id)
  const files = (await readdir(directory)).filter(name => name.endsWith('.html'))
  expect(files).toHaveLength(1)
  return readFile(join(directory, files[0]!), 'utf8')
}

function servedText(stage: WritingFixtureStage): string {
  return [...stage.sources.values()].map(source => source.text).join('\n')
}

function appliedId(fixture: Fixture, code: string): ArtifactId {
  const item = fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.find(entry => entry.dimensionCode === code)
  if (item === undefined) throw new Error(`Applied settings dimension ${code} is missing`)
  return item.artifact.id
}

function draftKeys(run: WritingRun): string[] {
  return run.attempts.filter(attempt => attempt.key.includes('/draft')).map(attempt => attempt.key)
}

function collectionCount(fixture: Fixture): number {
  return fixture.service.getManuscript(fixture.actor, fixture.novel.id).history.filter(item => item.target.kind === 'settings').length
}

it('names every pacing preset and pauses at each checkpoint only when the policy includes it', () => {
  expect(new Story.Config().pacingPreset).toBe('concept-serial')
  expect(new Story.Config().outlineReviewPause).toBe('all')
  expect(PACING_PRESET_WORD_RANGES['fast-payoff']).toEqual({ minChapterWords: 2200, maxChapterWords: 3000 })
  expect(PACING_PRESET_WORD_RANGES['concept-serial']).toEqual({ minChapterWords: 2600, maxChapterWords: 3800 })
  expect(PACING_PRESET_WORD_RANGES['suspense-drama']).toEqual({ minChapterWords: 3000, maxChapterWords: 5000 })
  expect(PACING_PRESET_WORD_RANGES.custom).toBeUndefined()
  expect(pausePolicyIncludes('all', 'settings')).toBe(true)
  expect(pausePolicyIncludes('all', 'book-outline')).toBe(true)
  expect(pausePolicyIncludes('all', 'chapter-outline')).toBe(true)
  expect(pausePolicyIncludes('settings', 'settings')).toBe(true)
  expect(pausePolicyIncludes('settings', 'book-outline')).toBe(false)
  expect(pausePolicyIncludes('book-outline', 'book-outline')).toBe(true)
  expect(pausePolicyIncludes('chapter-outline', 'chapter-outline')).toBe(true)
  expect(pausePolicyIncludes('none', 'settings')).toBe(false)
  expect(pausePolicyIncludes('none', 'chapter-outline')).toBe(false)
  const historical = { executionLimits: {} as RunExecutionLimits }
  expect(effectivePacingPreset(historical)).toBe('custom')
  expect(effectiveOutlinePause(historical)).toBe('none')
})

it('pauses at settings, the book outline and the chapter outlines, and keeps a per-call pacing override', { timeout: 360_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'all', pacingPreset: 'concept-serial' } })
  const scope = { ...fixture.input, settingsRoots: ['e6'], chapterCount: 1, throughChapter: 1 }
  const { pacingPreset: _preset, outlineReviewPause: _pause, ...legacyLimits } = fixture.runner.limits
  const legacy = await fixture.runs.begin(fixture.actor, {
    ...scope, requestId: parseRequestId('legacy-no-preset'), revision: null, executionLimits: legacyLimits,
    serviceLimits: { ...fixture.service.limits, ...fixture.service.researchLimits },
  })
  expect(legacy.executionLimits).not.toHaveProperty('pacingPreset')
  expect(legacy.executionLimits).not.toHaveProperty('outlineReviewPause')
  expect(effectivePacingPreset(legacy)).toBe('custom')
  expect(effectiveOutlinePause(legacy)).toBe('none')
  await fixture.runs.finish(fixture.actor, legacy.id, 'stopped', 'Stopped before native work.')
  const storedDefault = await fixture.runs.begin(fixture.actor, {
    ...scope, requestId: parseRequestId('stored-concept-serial'), revision: null, executionLimits: fixture.runner.limits,
    serviceLimits: { ...fixture.service.limits, ...fixture.service.researchLimits },
  })
  expect(fixture.runs.get(fixture.actor, storedDefault.id).executionLimits.pacingPreset).toBe('concept-serial')
  await fixture.runs.finish(fixture.actor, storedDefault.id, 'stopped', 'Stopped before native work.')

  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, { ...scope, pacingPreset: 'fast-payoff' })))
  expect(paused.error).toBeNull()
  expect(paused.status).toBe('awaiting_approval')
  expect(paused.executionLimits.pacingPreset).toBe('fast-payoff')
  expect(paused.executionLimits.outlineReviewPause).toBe('all')
  expect(paused.approvedCheckpoints).toBeUndefined()
  const approval = paused.awaitingApproval
  if (approval === undefined) throw new Error('Settings pause has no approval request')
  expect(approval.checkpoint).toBe('settings')
  const ids = ['a1', 'a2', 'e1', 'e5', 'e6'].map(code => appliedId(fixture, code))
  expect(approval.artifactIds).toEqual(ids)
  expect(approval.summary).toContain('## 核心设定与规则')
  expect(approval.summary).toContain('## 主要人物与作用')
  expect(approval.summary).toContain('类型 / 题材')
  expect(approval.summary).toContain('主角设定')
  expect(approval.summary).toContain('助攻角色')
  expect(approval.summary).toContain('配角群')
  expect(approval.summary).toContain('欲望/恐惧/缺陷')
  expect(approval.summary).toContain('守灯人')
  expect(approval.summary).toContain('林澜')
  expect(approval.summary).not.toContain('contentMarkdown')
  expect(approval.summary).not.toContain('dimensionCode')
  expect(approval.nextStepHint).toContain(paused.id)
  expect(approval.nextStepHint).toContain('story_revise')
  expect(approval.nextStepHint).toContain('story_resume')
  expect(approval.nextStepHint).toContain('retryUnknown')
  expect(approval.nextStepHint).toContain('ask_user_question')
  for (const id of ids) expect(approval.nextStepHint).toContain(id)
  expect(approval.nextStepHint).toContain(`e6(配角群): ${appliedId(fixture, 'e6')}`)
  const archive = await archiveHtml(fixture)
  expect(archive).toContain('id="settings"')
  expect(archive).toContain('守灯人')
  expect(archive).not.toContain('设定尚未定稿')
  const projection = fixture.ctx.sessionProjections.snapshot(fixture.parent.session).values['story-stage-deliveries']
  const progress = projection?.calls.flatMap(call => call.progress === undefined ? [] : [call.progress]).filter(item => item.runId === paused.id).at(-1)
  expect(progress).toMatchObject({ status: 'awaiting_approval', activeSteps: [] })

  const afterSettings = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(afterSettings.error).toBeNull()
  expect(afterSettings.status).toBe('awaiting_approval')
  expect(afterSettings.awaitingApproval?.checkpoint).toBe('book-outline')
  expect(afterSettings.approvedCheckpoints).toEqual(['settings'])

  const afterBook = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(afterBook.error).toBeNull()
  expect(afterBook.status).toBe('awaiting_approval')
  expect(afterBook.awaitingApproval?.checkpoint).toBe('chapter-outline')
  expect(afterBook.approvedCheckpoints).toEqual(['settings', 'book-outline'])

  const completed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(completed.error).toBeNull()
  expect(completed.status).toBe('completed')
  expect(completed.awaitingApproval).toBeUndefined()
  expect(completed.approvedCheckpoints).toEqual(['settings', 'book-outline', 'chapter-outline'])
  expect(fixture.service.getManuscript(fixture.actor, fixture.novel.id).appliedChapters).toHaveLength(1)
  expect(fixture.runs.get(fixture.actor, paused.id).executionLimits.pacingPreset).toBe('fast-payoff')
})

it('revises a leaf dimension during the settings pause and resumes onto that revision without rerunning unchanged dimensions', { timeout: 360_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'all' } })
  const scope = { ...fixture.input, settingsRoots: ['e6'], chapterCount: 1, throughChapter: 1 }
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(paused.status).toBe('awaiting_approval')
  expect(paused.awaitingApproval?.checkpoint).toBe('settings')
  const before = { a1: appliedId(fixture, 'a1'), a2: appliedId(fixture, 'a2'), e1: appliedId(fixture, 'e1'), e5: appliedId(fixture, 'e5'), e6: appliedId(fixture, 'e6') }
  const drafts = draftKeys(paused)
  const collections = collectionCount(fixture)
  const instructions = '把配角群改成灯塔学徒周晚独自守夜，不再跟随林澜出航。'
  const revised = fulfilled(await fixture.run(exec => fixture.runner.revise(exec, {
    ...scope, mode: 'revise', requestId: parseRequestId('revise-leaf-e6'), revision: { baseArtifactId: before.e6, instructions },
  })))
  expect(revised.error).toBeNull()
  expect(revised.status).toBe('completed')
  const leaf = appliedId(fixture, 'e6')
  expect(leaf).not.toBe(before.e6)

  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('awaiting_approval')
  expect(resumed.awaitingApproval?.checkpoint).toBe('book-outline')
  expect(resumed.approvedCheckpoints).toEqual(['settings'])
  expect(appliedId(fixture, 'a1')).toBe(before.a1)
  expect(appliedId(fixture, 'a2')).toBe(before.a2)
  expect(appliedId(fixture, 'e1')).toBe(before.e1)
  expect(appliedId(fixture, 'e5')).toBe(before.e5)
  expect(appliedId(fixture, 'e6')).toBe(leaf)
  expect(draftKeys(resumed)).toEqual(drafts)
  expect(collectionCount(fixture)).toBeGreaterThan(collections)
  const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'settings')
  expect(head).toMatchObject({ stale: false })
  expect(head?.inputRefs.some(ref => ref.artifactId === leaf)).toBe(true)
  const books = [...fixture.stages.values()].filter(stage => stage.kind === 'book-outline' && servedText(stage).includes(instructions))
  expect(books.length).toBeGreaterThan(0)
})

it('refreshes stale descendants after an upstream revision during the settings pause and plans the book from the new settings', { timeout: 360_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'all' } })
  const scope = { ...fixture.input, settingsRoots: ['e6'], chapterCount: 1, throughChapter: 1 }
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(paused.awaitingApproval?.checkpoint).toBe('settings')
  const before = { a1: appliedId(fixture, 'a1'), a2: appliedId(fixture, 'a2'), e1: appliedId(fixture, 'e1'), e5: appliedId(fixture, 'e5'), e6: appliedId(fixture, 'e6') }
  const drafts = draftKeys(paused)
  const instructions = '把主角改成港务学徒周晚，林澜改为她的师父。'
  const revised = fulfilled(await fixture.run(exec => fixture.runner.revise(exec, {
    ...scope, mode: 'revise', requestId: parseRequestId('revise-upstream-e1'), revision: { baseArtifactId: before.e1, instructions },
  })))
  expect(revised.error).toBeNull()
  expect(revised.status).toBe('completed')
  expect(appliedId(fixture, 'e1')).not.toBe(before.e1)
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.find(item => item.dimensionCode === 'e5')?.stale).toBe(true)
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.find(item => item.dimensionCode === 'e6')?.stale).toBe(true)

  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('awaiting_approval')
  expect(resumed.awaitingApproval?.checkpoint).toBe('book-outline')
  expect(resumed.approvedCheckpoints).toEqual(['settings'])
  expect(resumed.error ?? '').not.toContain('request-conflict')
  expect(resumed.error ?? '').not.toContain('revision-conflict')
  expect(appliedId(fixture, 'a1')).toBe(before.a1)
  expect(appliedId(fixture, 'a2')).toBe(before.a2)
  expect(appliedId(fixture, 'e1')).not.toBe(before.e1)
  expect(appliedId(fixture, 'e5')).not.toBe(before.e5)
  expect(appliedId(fixture, 'e6')).not.toBe(before.e6)
  expect(draftKeys(resumed).length).toBeGreaterThan(drafts.length)
  const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'settings')
  expect(head).toMatchObject({ stale: false })
  expect(head?.inputRefs.some(ref => ref.artifactId === appliedId(fixture, 'e1'))).toBe(true)
  expect(head?.inputRefs.some(ref => ref.artifactId === appliedId(fixture, 'e5'))).toBe(true)
  const books = [...fixture.stages.values()].filter(stage => stage.kind === 'book-outline' && servedText(stage).includes(instructions))
  expect(books.length).toBeGreaterThan(0)
})

it('regenerates stale descendants after a snapshot-reuse settings pause with no attempts of its own', { timeout: 360_000 }, async () => {
  const fixture = await useWritingFixture({ executionLimits: { outlineReviewPause: 'none' } })
  const scope = { ...fixture.input, settingsRoots: ['e6'], chapterCount: 1, throughChapter: 1 }
  const seeded = fulfilled(await fixture.run(exec => fixture.runner.start(exec, scope)))
  expect(seeded.status).toBe('completed')
  expect(fixture.service.findSettingsSnapshot(fixture.actor, fixture.novel.id, fixture.novel.brief.id, ['e6'])?.artifactId).toBeDefined()
  const paused = fulfilled(await fixture.run(exec => fixture.runner.start(exec, {
    ...scope, requestId: parseRequestId('reuse-snapshot-settings-pause'), pauseAfterOutline: 'all',
  })))
  expect(paused.error).toBeNull()
  expect(paused.status).toBe('awaiting_approval')
  expect(paused.awaitingApproval?.checkpoint).toBe('settings')
  expect(paused.attempts).toHaveLength(0)
  const before = { a1: appliedId(fixture, 'a1'), a2: appliedId(fixture, 'a2'), e1: appliedId(fixture, 'e1'), e5: appliedId(fixture, 'e5'), e6: appliedId(fixture, 'e6') }
  const instructions = '把主角改成港务学徒周晚，林澜改为她的师父，下游人物必须跟着新主角重算。'
  const revised = fulfilled(await fixture.run(exec => fixture.runner.revise(exec, {
    ...scope, mode: 'revise', requestId: parseRequestId('revise-snapshot-e1'), revision: { baseArtifactId: before.e1, instructions },
  })))
  expect(revised.error).toBeNull()
  expect(revised.status).toBe('completed')
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.find(item => item.dimensionCode === 'e5')?.stale).toBe(true)
  expect(fixture.service.getSettings(fixture.actor, fixture.novel.id).applied.find(item => item.dimensionCode === 'e6')?.stale).toBe(true)

  const resumed = fulfilled(await fixture.run(exec => fixture.runner.resume(exec, paused.id, false)))
  expect(resumed.error).toBeNull()
  expect(resumed.status).toBe('awaiting_approval')
  expect(resumed.awaitingApproval?.checkpoint).toBe('book-outline')
  expect(resumed.approvedCheckpoints).toEqual(['settings'])
  expect(appliedId(fixture, 'a1')).toBe(before.a1)
  expect(appliedId(fixture, 'a2')).toBe(before.a2)
  expect(appliedId(fixture, 'e1')).not.toBe(before.e1)
  expect(appliedId(fixture, 'e5')).not.toBe(before.e5)
  expect(appliedId(fixture, 'e6')).not.toBe(before.e6)
  const refreshedDrafts = [...fixture.stages.values()].filter(stage => stage.kind === 'settings' && stage.task?.batch === 'draft' && servedText(stage).includes(instructions))
  expect(refreshedDrafts.length).toBeGreaterThan(0)
  expect(resumed.attempts.some(attempt => attempt.key.includes('settings/batch/') && attempt.key.includes('/draft'))).toBe(true)
  expect(resumed.attempts.some(attempt => attempt.key.includes('settings/rebind/'))).toBe(false)
  const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'settings')
  expect(head).toMatchObject({ stale: false })
  expect(head?.inputRefs.some(ref => ref.artifactId === appliedId(fixture, 'e1'))).toBe(true)
  expect(head?.inputRefs.some(ref => ref.artifactId === appliedId(fixture, 'e5'))).toBe(true)
  const books = [...fixture.stages.values()].filter(stage => stage.kind === 'book-outline' && servedText(stage).includes(instructions))
  expect(books.length).toBeGreaterThan(0)
})
