import { expect, it } from 'vitest'
import { useWritingFixture } from './support/writing-fixture.ts'

/**
 * Version 17 trims a review to the documents that define its candidate.
 * A review judges the candidate against the brief, the applied settings and the outlines; research evidence and an
 * earlier review are generation inputs. The declared reference set the review echoes is never trimmed, so the stored
 * review still names every source its candidate was generated from.
 */
it('reads no research evidence in an explicit version-17 review while the declared reference set keeps it', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture()
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1, promptVersion: 17 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(outcome.value.promptVersion).toBe(17)
  const reviews = [...fixture.stages.values()].filter(stage => stage.kind === 'review')
  expect(reviews.length).toBeGreaterThan(0)
  for (const stage of reviews) {
    const served = [...stage.sources.values()]
    expect(served.some(source => source.kind === 'research-evidence'), stage.sessionId).toBe(false)
    expect(served.some(source => source.kind === 'review'), stage.sessionId).toBe(false)
    // The declared set still names more sources than were served, which is what keeps the review receipt honest.
    expect(stage.task!.inputRefs.length).toBeGreaterThanOrEqual(served.length)
  }
})

it('serves only the reviewed chapter of the book outline to a version-17 chapter review', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture()
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1, promptVersion: 17 }))
  if (outcome.status === 'rejected') throw outcome.reason
  // A review of the book outline reads its own candidate, so only sources other than the reviewed version are fed.
  const chapterReviews = [...fixture.stages.values()].filter(stage => stage.kind === 'review'
    && [...stage.sources.values()].some(source => source.kind === 'book-outline' && source.artifactId !== stage.task!.reviewed!.artifactId))
  expect(chapterReviews.length).toBeGreaterThan(0)
  for (const stage of chapterReviews) {
    const outline = [...stage.sources.values()].find(source => source.kind === 'book-outline')!
    const stored = fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: outline.artifactId })
    expect(outline.view, stage.sessionId).toBe('feed')
    expect([...outline.text].length, stage.sessionId).toBeLessThan([...stored.text].length)
    // The feed is plain lines, never JSON scaffolding.
    expect(outline.text).not.toContain('"chapterNumber"')
  }
  // A review of the book outline itself still reads every chapter of it: the candidate is never trimmed.
  for (const stage of [...fixture.stages.values()].filter(item => item.kind === 'review')) {
    for (const source of [...stage.sources.values()].filter(item => item.kind === 'book-outline' && item.view === 'feed')) {
      expect(stage.task!.reviewed!.artifactId, `${stage.sessionId} reviews the book outline it was fed`).not.toBe(source.artifactId)
    }
  }
})

it('keeps the version-16 review reading every input, so its prompt contract stays frozen', { timeout: 180_000 }, async () => {
  const fixture = await useWritingFixture()
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1, promptVersion: 16 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(outcome.value.promptVersion).toBe(16)
  const reviews = [...fixture.stages.values()].filter(stage => stage.kind === 'review')
  expect(reviews.length).toBeGreaterThan(0)
  // A version-16 chapter review still reads the research evidence and the whole book outline as prose.
  expect(reviews.some(stage => [...stage.sources.values()].some(source => source.kind === 'research-evidence'))).toBe(true)
  for (const stage of reviews) for (const source of stage.sources.values()) expect(source.view, `${stage.sessionId} ${source.kind}`).toBe('prose')
})

/**
 * Version 18 records on new runs and inherits the version-17 read trimming: a review still omits research evidence and
 * an earlier review, the declared reference set still names them, and a chapter's book outline is served as its feed.
 */
it('inherits the version-17 review trimming on the version-18 default run', { timeout: 120_000 }, async () => {
  const fixture = await useWritingFixture()
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  expect(outcome.value.promptVersion).toBe(21)
  const reviews = [...fixture.stages.values()].filter(stage => stage.kind === 'review')
  expect(reviews.length).toBeGreaterThan(0)
  for (const stage of reviews) {
    const served = [...stage.sources.values()]
    expect(served.some(source => source.kind === 'research-evidence'), stage.sessionId).toBe(false)
    expect(served.some(source => source.kind === 'review'), stage.sessionId).toBe(false)
    expect(stage.task!.inputRefs.length, stage.sessionId).toBeGreaterThanOrEqual(served.length)
    for (const source of served.filter(item => item.kind === 'chapter-outline')) expect(source.view, `${stage.sessionId} ${source.kind}`).toBe('prose')
  }
  const chapterReviews = reviews.filter(stage => [...stage.sources.values()].some(source => source.kind === 'book-outline' && source.artifactId !== stage.task!.reviewed!.artifactId))
  expect(chapterReviews.length).toBeGreaterThan(0)
  for (const stage of chapterReviews) expect([...stage.sources.values()].filter(source => source.kind === 'book-outline').every(source => source.view === 'feed'), stage.sessionId).toBe(true)
})
