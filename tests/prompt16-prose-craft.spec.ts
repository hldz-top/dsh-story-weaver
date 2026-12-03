/** Version 16 turns three prose-craft preferences into body-generation requirements. */
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { buildStagePrompt, type PromptVersion } from '../src/stage-prompts.ts'

/** Same request shape as the frozen version-1 hashes, so a version-15 body prompt stays comparable. */
const base = {
  novelId: 'novel_00000000-0000-4000-8000-000000000000' as never,
  inputs: [{ artifactId: 'artifact_00000000-0000-4000-8000-000000000001' as never, sha256: '0'.repeat(64), kind: 'settings', chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}
const body = (promptVersion: PromptVersion) => buildStagePrompt({ ...base, kind: 'body', promptVersion })
const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

it('adds the version-16 prose-craft sentences to the body only', () => {
  const current = body(16)
  expect(current).toContain('Show the story, never the author’s reasoning')
  expect(current).toContain('Never narrate from a later time')
  expect(current).toContain('Break the rhythm with short sentences')
  expect(current).toContain('no chain such as 「A 就是 B，B 就是 C」')
  expect(current).toContain('Do not write 后来会想起, 后来会说, 多年以后')
  expect(current).toContain('one sentence of four Han characters or fewer per six sentences')
  // The rule keeps a viewpoint character's own thinking, which is the book's comic engine, and scopes the general
  // later-time sentence to the scene so a closing hook is not banned along with the defect.
  expect(current).toContain('The viewpoint character may still think in their own terms')
  expect(current).toContain('Within a scene, information reaches the reader only as it happens')
  expect(body(15)).not.toContain('Show the story, never the author’s reasoning')
  expect(body(15)).not.toContain('Break the rhythm')
})

it('replaces the financial-metaphor ban with the character-voice wording on version 16', () => {
  expect(body(15)).toContain('even where a setting or outline asks for them')
  expect(body(16)).not.toContain('even where a setting or outline asks for them')
  expect(body(16)).toContain('A character may speak in their own accounting diction')
  // The borrowed-metaphor example stays banned in both versions; only the scope of the ban moved.
  expect(body(15)).toContain('这条路的气密性比我的信用评级还差')
  expect(body(16)).toContain('这条路的气密性比我的信用评级还差')
  // Version 16 must not veto a ledger the chapter outline requires: a brief can demand that panel, and a blocking
  // obligations finding would otherwise force a repair that the writer prompt itself forbids.
  expect(body(16)).toContain('that the chapter outline requires keeps its planned lines and labels')
  // The version-3 AI-tone paragraph says the metaphor ban wins; version 16 has to settle that order for its own text.
  expect(body(16)).toContain('the ban on technical metaphors comes first, that ban covers the narrator only')
})

/** SHA-256 of the version-15 body prompt for the request above; version 16 must not alter it. */
it('keeps the version-15 body prompt byte-identical to its historical text', () => {
  expect(sha256(body(15))).toBe('66a636ef40a6c0865e129efbc1910fe8dc412c256216a220e1feabf646334b8b')
  expect(sha256(body(16))).not.toBe(sha256(body(15)))
})

it('keeps the version-16 length guidance out of version 15', () => {
  expect(body(16)).toContain('deepen scene actions, character interiority or consequential dialogue')
  expect(body(16)).toContain('Preserve every scene identity from the chapter outline')
  expect(body(15)).not.toContain('deepen scene actions, character interiority or consequential dialogue')
  expect(body(15)).not.toContain('Preserve every scene identity from the chapter outline')
})
