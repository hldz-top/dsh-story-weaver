import { expect, it } from 'vitest'
import { parseStoryStageDeliveries } from '../src/stage-delivery.ts'

const delivery = {
  runId: 'run_88888888-8888-4888-8888-888888888888',
  source: { kind: 'artifact', artifactId: '11111111-1111-4111-8111-111111111111' },
  path: '/workspace/.dsh-story/novel/version.md', description: 'Chapter 2 body · v3', eventSeq: 12,
}
const wire = { version: 1, calls: [{ callId: 'writing-call', deliveries: [delivery] }] }

it('reads an archive delivery as its own source and refuses a malformed novel id', () => {
  const archive = { ...delivery, source: { kind: 'archive', novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc' }, description: '【网页档案】《青囊赘婿》生成档案（推荐打开阅读）' }
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [archive] }] })).toEqual({ version: 1, calls: [{ callId: 'writing-call', deliveries: [archive] }] })
  expect(parseStoryStageDeliveries({ version: 1, calls: [{ callId: 'writing-call', deliveries: [{ ...archive, source: { kind: 'archive', novelId: '../novel' } }] }] })).toBeUndefined()
})

it('reads complete artifact and rejected-output deliveries without changing their paths or identities', () => {
  const value = { ...wire, calls: [{ callId: 'writing-call', deliveries: [delivery, {
    ...delivery, source: { kind: 'rejected-output', attemptId: 'attempt_22222222-2222-4222-8222-222222222222' },
    path: '/workspace/.dsh-story/rejected/raw.md', description: 'Rejected chapter body output', eventSeq: 15,
  }] }] }
  expect(parseStoryStageDeliveries(value)).toEqual(value)
  expect(parseStoryStageDeliveries({ version: 1, calls: [] })).toEqual({ version: 1, calls: [] })
})

it.each([
  { ...wire, version: 2 },
  { ...wire, calls: [wire.calls[0], wire.calls[0]] },
  { ...wire, unknown: true },
  { ...wire, calls: [{ callId: ' ', deliveries: [delivery] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, path: '' }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, description: '' }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, eventSeq: -1 }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, source: { kind: 'artifact' } }] }] },
  { ...wire, calls: [{ callId: 'writing-call', deliveries: [{ ...delivery, source: { kind: 'artifact', artifactId: 'id', attemptId: 'id' } }] }] },
])('refuses a malformed whole projection rather than omitting invalid deliveries: %j', value => {
  expect(parseStoryStageDeliveries(value)).toBeUndefined()
})
