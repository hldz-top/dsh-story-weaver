import { expect, it } from 'vitest'
import { defineStoryTool } from '../src/tools.ts'

/**
 * A record written before content digests were removed still carries `sha256` on its references.
 * The published tool schemas declare `additionalProperties: false` without that field, so a payload that kept it
 * would be rejected by host validation. Every tool result leaves through the digest filter.
 */
it('removes a legacy digest from a nested tool result before the host validates it', async () => {
  const tool = defineStoryTool({
    name: 'fixture_legacy_ref',
    description: 'Return a reference shaped like an older stored record.',
    parameters: {},
    output: { schema: { type: 'object', additionalProperties: false }, render: () => [] },
    isConcurrencySafe: () => true,
    execute: async () => ({
      brief: { id: 'artifact_1234abcd', kind: 'creative-brief', revision: 1, sha256: 'a'.repeat(64), chars: 2, bytes: 2 },
      briefHistory: [
        { id: 'artifact_1234abcd', kind: 'creative-brief', revision: 1, sha256: 'a'.repeat(64), chars: 2, bytes: 2 },
        { id: 'artifact_5678ef01', kind: 'creative-brief', revision: 1, chars: 2, bytes: 2 },
      ],
      runs: [{ id: 'run_1', attempts: [{ inputRefs: [{ artifactId: 'artifact_1234abcd', sha256: 'a'.repeat(64) }] }] }],
    }),
  } as never)
  const value = await tool.execute({}, {} as never) as Record<string, unknown>
  expect(JSON.stringify(value)).not.toContain('sha256')
  expect(value).toMatchObject({
    brief: { id: 'artifact_1234abcd', kind: 'creative-brief', revision: 1, chars: 2, bytes: 2 },
    briefHistory: [
      { id: 'artifact_1234abcd', kind: 'creative-brief', revision: 1, chars: 2, bytes: 2 },
      { id: 'artifact_5678ef01', kind: 'creative-brief', revision: 1, chars: 2, bytes: 2 },
    ],
    runs: [{ id: 'run_1', attempts: [{ inputRefs: [{ artifactId: 'artifact_1234abcd' }] }] }],
  })
})
