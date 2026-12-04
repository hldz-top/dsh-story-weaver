/** Planning and body can name different host routes. Inherit keeps the parent model. */
import { expect, it } from 'vitest'
import { equalWritingModelMaps, normalizeWritingModel, stageWritingRole } from '../src/writing-model.ts'
import { useWritingFixture } from './support/writing-fixture.ts'

it('rejects an OpenCode Go route inside a stage map', () => {
  expect(() => normalizeWritingModel({ review: { provider: 'opencode-go', model: 'fast' } })).toThrow(/opencode-go is not provided by this plugin/)
  expect(normalizeWritingModel('inherit')).toEqual({
    settings: 'inherit', planning: 'inherit', body: 'inherit', review: 'inherit', continuity: 'inherit',
  })
  expect(normalizeWritingModel({ body: { provider: 'stage-fixture', model: 'strong-body' } })).toEqual({
    settings: 'inherit', planning: 'inherit', body: { provider: 'stage-fixture', model: 'strong-body' }, review: 'inherit', continuity: 'inherit',
  })
  expect(normalizeWritingModel({ settings: { provider: 'stage-fixture', model: 'settings-model' }, continuity: 'inherit' })).toMatchObject({
    settings: { provider: 'stage-fixture', model: 'settings-model' }, continuity: 'inherit',
  })
})

it('treats a historical three-key inherit map as the same route as a five-key inherit deployment', () => {
  const historical = { planning: 'inherit' as const, review: 'inherit' as const, body: { provider: 'stage-fixture', model: 'strong-body' } }
  const current = normalizeWritingModel({ ...historical, settings: 'inherit', continuity: 'inherit' })
  expect(equalWritingModelMaps(historical, current)).toBe(true)
  expect(equalWritingModelMaps(historical, { ...current, settings: { provider: 'stage-fixture', model: 'other' } })).toBe(false)
  expect(equalWritingModelMaps(undefined, { settings: 'inherit', planning: 'inherit', body: 'inherit', review: 'inherit', continuity: 'inherit' })).toBe(true)
  expect(stageWritingRole('settings')).toBe('settings')
  expect(stageWritingRole('continuity')).toBe('continuity')
  expect(stageWritingRole('research')).toBe('inherit')
  expect(stageWritingRole('citation-repair')).toBe('review')
})

it('sends body text to the named model and leaves planning on the parent route', async () => {
  const fixture = await useWritingFixture({ executionLimits: { writingModel: { planning: 'inherit', review: 'inherit', body: { provider: 'stage-fixture', model: 'strong-body' } } } })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status).toBe('completed')
  const kindOf = (request: typeof fixture.childRequests[number]) => {
    const marker = '\n\nTASK_DATA\n\n'
    const texts = request.messages.flatMap(message => message.content.flatMap(block => block.type === 'text' ? [block.text] : []))
    // A version-19 body request is the plain Chinese brief, with no TASK_DATA envelope to read its kind from.
    if (texts.some(text => text.includes('# 写作要求') && text.includes('=== SCENE'))) return 'body'
    const text = texts.find(item => item.includes(marker))
    if (text === undefined) return undefined
    const body = text.slice(text.indexOf(marker) + marker.length)
    const hosted = body.indexOf('\n\nHOST_INPUTS\n\n')
    return (JSON.parse(hosted < 0 ? body : body.slice(0, hosted)) as { kind?: string }).kind
  }
  const body = fixture.childRequests.filter(request => kindOf(request) === 'body')
  expect(body.length).toBeGreaterThan(0)
  expect(body.every(request => request.provider === 'stage-fixture' && request.model === 'strong-body')).toBe(true)
  const outline = fixture.childRequests.filter(request => kindOf(request) === 'book-outline')
  expect(outline.length).toBeGreaterThan(0)
  expect(outline.every(request => request.model === 'inherited-model')).toBe(true)
  expect(fixture.ctx.llm.listProviders().map(provider => provider.id)).not.toContain('opencode-go')
})
