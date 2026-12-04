import { expect, it } from 'vitest'
import {
  artifactIdSchema, nextArtifactId, nextNovelId, novelIdSchema, parseNovelId, shortStoryId,
} from '../src/contracts.ts'
import { parseAttemptId, parseRunId } from '../src/run-store.ts'

const legacyUuid = '00c38d7c-50d8-4a1b-93f0-188daf5a9859'

it('generates git-style 8-character hex novel and artifact ids', () => {
  for (let index = 0; index < 64; index += 1) {
    expect(nextNovelId(() => false)).toMatch(/^novel_[0-9a-f]{8}$/)
    expect(nextArtifactId(() => false)).toMatch(/^artifact_[0-9a-f]{8}$/)
  }
})

it('retries a colliding short id instead of duplicating it', () => {
  let novelCalls = 0
  expect(nextNovelId(() => { novelCalls += 1; return novelCalls < 3 })).toMatch(/^novel_[0-9a-f]{8}$/)
  expect(novelCalls).toBe(3)
  let artifactCalls = 0
  expect(nextArtifactId(() => { artifactCalls += 1; return artifactCalls < 3 })).toMatch(/^artifact_[0-9a-f]{8}$/)
  expect(artifactCalls).toBe(3)
})

it('accepts historical 36-character UUID identities for novels, artifacts, runs and attempts', () => {
  expect(novelIdSchema.parse(`novel_${legacyUuid}`)).toBe(`novel_${legacyUuid}`)
  expect(artifactIdSchema.parse(`artifact_${legacyUuid}`)).toBe(`artifact_${legacyUuid}`)
  expect(parseRunId(`run_${legacyUuid}`)).toBe(`run_${legacyUuid}`)
  expect(parseAttemptId(`attempt_${legacyUuid}`)).toBe(`attempt_${legacyUuid}`)
})

it('accepts git-style 8-character identities for novels, artifacts, runs and attempts', () => {
  expect(parseNovelId('novel_6bdb3a47')).toBe('novel_6bdb3a47')
  expect(artifactIdSchema.parse('artifact_ef0b0569')).toBe('artifact_ef0b0569')
  expect(parseRunId('run_1a2b3c4d')).toBe('run_1a2b3c4d')
  expect(parseAttemptId('attempt_9f8e7d6c')).toBe('attempt_9f8e7d6c')
})

it('rejects identities that are neither the short nor the historical UUID form', () => {
  for (const value of ['novel_6bdb3a4', 'novel_6bdb3a47a', 'novel_6BDB3A47', `run_${legacyUuid}`, `novel_${legacyUuid.slice(0, -1)}`, 'novel_']) {
    expect(() => parseNovelId(value)).toThrow()
  }
  for (const value of ['artifact_6bdb3a4', 'artifact_6BDB3A47', `novel_${legacyUuid}`, `artifact_${legacyUuid}1`]) {
    expect(() => artifactIdSchema.parse(value)).toThrow()
  }
  for (const value of ['run_6bdb3a4', 'run_6BDB3A47', `attempt_${legacyUuid}`, `run_${legacyUuid}1`]) expect(() => parseRunId(value)).toThrow()
  for (const value of ['attempt_6bdb3a4', 'attempt_6BDB3A47', `run_${legacyUuid}`, `attempt_${legacyUuid.slice(0, -1)}`]) {
    expect(() => parseAttemptId(value)).toThrow()
  }
  for (const value of [1, null, undefined, '6bdb3a47', '']) expect(() => parseNovelId(value)).toThrow()
})

it('shortens any historical UUID identifier to its git-style shows-form prefix', () => {
  for (const prefix of ['novel', 'artifact', 'run', 'attempt']) {
    expect(shortStoryId(`${prefix}_${legacyUuid}`)).toBe(`${prefix}_${legacyUuid.slice(0, 8)}`)
    expect(shortStoryId(`${prefix}_${legacyUuid.slice(0, 8)}`)).toBe(`${prefix}_${legacyUuid.slice(0, 8)}`)
  }
  expect(shortStoryId('novel_6bdb3a47')).toBe('novel_6bdb3a47')
  expect(shortStoryId('scene-1')).toBe('scene-1')
  expect(shortStoryId(`${legacyUuid}`)).toBe(legacyUuid)
  expect(shortStoryId(`artifact_${legacyUuid.slice(0, 8)}-extra`)).toBe(`artifact_${legacyUuid.slice(0, 8)}-extra`)
  expect(shortStoryId('')).toBe('')
})
