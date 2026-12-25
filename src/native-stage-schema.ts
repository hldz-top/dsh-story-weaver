/** Native DSH publication of the canonical writing-stage schemas. */
import { assertObjectJsonSchema, type ObjectJsonSchema } from '@deepseek-ai/dsh-tools'
import { z } from 'zod'
import { openChecklistModelSchema, type OpenChecklistCode } from './open-dimension-checklist.ts'
import { bookOutlineSchemaLegacy, bookOutlineSchemaV7, bookOutlineSchemaV24, bookOutlineSchemaV25, chapterOutlineSchemaCast, chapterOutlineSchemaLegacy, chapterOutlineSchemaV1, chapterOutlineSchemaV7, chapterOutlineSchemaV15, chapterOutlineSchemaV15Cast, chapterOutlineSchemaV20, chapterOutlineSchemaV20Cast, chapterOutlineSchemaV20Hook, chapterOutlineSchemaV20HookCast, chapterOutlineSchemaV23, chapterOutlineSchemaV23Cast, chapterOutlineSchemaV23Hook, chapterOutlineSchemaV23HookCast, chapterOutlineSchemaV26, chapterOutlineSchemaV26Cast, chapterOutlineSchemaV26Hook, chapterOutlineSchemaV26HookCast, continuitySchemaHook, continuitySchemaLegacy, continuitySchemaPlants, continuitySchemaV14, continuitySchemaV15, continuitySchemaV26, continuitySchemaV26Hook, continuitySchemaV26Plants, continuitySnapshotSchemaHook, continuitySnapshotSchemaPlants, continuitySnapshotSchemaV14, continuitySnapshotSchemaV15, continuitySnapshotSchemaV26, continuitySnapshotSchemaV26Hook, continuitySnapshotSchemaV26Plants, reviewParagraphSchema, reviewParagraphSchemaV8, reviewParagraphSchemaV11, reviewParagraphSchemaV13, reviewParagraphSchemaV15, StageOutputSchemas } from './stage-output.ts'
import { CURRENT_PROMPT_VERSION, type PromptVersion, type StagePromptKind } from './stage-prompts.ts'
import { ARTIFACT_ID_PATTERN, LEGACY_ARTIFACT_ID_PATTERN } from './contracts.ts'

const nativeFields = new Set(['type', 'required', 'additionalProperties', 'enum', 'const', 'description', 'title', 'default', 'examples'])
const hostConstraints = new Set(['minLength', 'minItems', 'pattern', 'exclusiveMinimum', 'maximum'])

function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${path} must be a schema object`)
  return value as Record<string, unknown>
}

function project(value: unknown, path: string, ancestors: Set<object>): Record<string, unknown> {
  const source = record(value, path)
  if (ancestors.has(source)) throw new Error(`${path} contains a cyclic schema`)
  ancestors.add(source)
  const output: Record<string, unknown> = {}
  const constraints: string[] = []
  for (const key of Reflect.ownKeys(source)) {
    if (key === '~standard' && path === 'schema' && !Object.prototype.propertyIsEnumerable.call(source, key)) continue
    if (typeof key !== 'string') throw new Error(`${path} contains unsupported symbol metadata`)
    const field = source[key]
    if (key === '$schema' && path === 'schema' && typeof field === 'string') continue
    if (hostConstraints.has(key)) {
      if (key === 'pattern' ? typeof field !== 'string' : typeof field !== 'number' || !Number.isFinite(field)) {
        throw new Error(`${path}.${key} has an invalid host constraint`)
      }
      constraints.push(`${key}=${JSON.stringify(field)}`)
    } else if (nativeFields.has(key)) {
      output[key] = field
    } else if (key === 'properties') {
      output[key] = Object.fromEntries(Object.entries(record(field, `${path}.properties`)).map(([name, child]) => [name, project(child, `${path}.properties.${name}`, ancestors)]))
    } else if (key === 'items') {
      output[key] = project(field, `${path}.items`, ancestors)
    } else if (key === 'oneOf' && Array.isArray(field)) {
      output[key] = field.map((child, index) => project(child, `${path}.oneOf[${index}]`, ancestors))
    } else {
      throw new Error(`${path}.${key} is unsupported by native stage schema publication`)
    }
  }
  if (constraints.length > 0) {
    if (output.description !== undefined && typeof output.description !== 'string') throw new Error(`${path}.description must be a string`)
    const note = `Host validation requires ${constraints.join('; ')}.`
    output.description = output.description === undefined ? note : `${output.description} ${note}`
  }
  ancestors.delete(source)
  return output
}

/**
 * Adapt canonical JSON Schema to DSH's enforced structural subset.
 * @param schema - The stage compiler's object schema; unknown keywords reject.
 * @returns Native schema with host-only constraints preserved as descriptions.
 */
export function projectNativeStageSchema(schema: object): ObjectJsonSchema {
  const output = project(schema, 'schema', new Set())
  assertObjectJsonSchema(output)
  return output
}

/**
 * Rewrite the artifact-reference pattern back to its pre-version-16 text, so a version 1–15 prompt keeps publishing
 * the bytes it always published. Only the declared pattern text changes; no other field or constraint moves.
 * @param value - Published schema for an older prompt version.
 * @param requireDigest - Whether references still publish the content digest. A version 1–15 run started against
 * artifacts written before digests were removed keeps the historical bytes; one whose inputs no longer carry a digest
 * publishes the relaxed field so the run can complete instead of demanding a value nothing can supply.
 * @returns The same schema with the legacy artifact identifier pattern.
 */
function withLegacyArtifactIdPattern(value: unknown, requireDigest = true): ObjectJsonSchema {
  if (Array.isArray(value)) return value.map(item => withLegacyArtifactIdPattern(item)) as unknown as ObjectJsonSchema
  if (value === null || typeof value !== 'object') return value as ObjectJsonSchema
  const mapped: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    // The host subset keeps `pattern` as a constraint, or restates it inside a description; both carry the text.
    if (typeof field === 'string') mapped[key] = field.replaceAll(ARTIFACT_ID_PATTERN, LEGACY_ARTIFACT_ID_PATTERN)
    else mapped[key] = withLegacyArtifactIdPattern(field, requireDigest)
  }
  // Versions 1–15 published the content digest as a required field of every artifact reference.
  const properties = mapped.properties as Record<string, unknown> | undefined
  if (requireDigest && properties !== undefined && 'artifactId' in properties && 'sha256' in properties) {
    const required = Array.isArray(mapped.required) ? [...mapped.required as string[]] : []
    if (!required.includes('sha256')) required.push('sha256')
    mapped.required = required
  }
  return mapped as unknown as ObjectJsonSchema
}

/**
 * Publish a writing-stage output schema for native child capture.
 * @param kind - The canonical stage schema selected by the writing run.
 * @param promptVersion - The run's prompt version. Version 1 chapter outlines omit `stateNotes`. Versions before 7 still
 * require `targetWords`. Version 7 book and chapter outlines omit it, so the model is not asked for a word number.
 * Version 7 reviews cite `{ paragraphId, problem }` instead of a copied quote. Version 8 adds optional `briefQuote` on each issue.
 * Versions before 9 publish continuity characters as `{ name, state }` only. Version 9 adds optional `name_note`.
 * Version 10 publishes the same schemas as version 9. Version 11 publishes the same schemas as version 10.
 * Advisory review metrics are task data, not output fields. Version 12 reviews add category `pov` and optional `paragraphId`.
 * Version 13 adds optional `poison` on each review issue. Version 14 publishes the same schemas as version 13.
 * Version 15 publishes optional `plants` when the plant ledger is on, and optional `hookType` when hook rotation is on.
 * Either switch false omits that field. Versions 1–14 never publish `plants` or `hookType`.
 * Version 20 adds the optional `pressure`, `turn`, `valueShift` and `cliffhanger` fields. Version 23 additionally
 * publishes the optional scene `payoff`; versions 1–22 keep their exact published bytes.
 * Version 24 publishes optional `pitch` on book outlines; versions 1–23 keep their exact published book-outline bytes.
 * Version 25 publishes the version-25 pitch card (`storyGenes`, `openingOptions`). Version 24 keeps publishing
 * {@link bookOutlineSchemaV24} byte for byte.
 * @returns An object-root schema; the caller must still run canonical admission.
 */
export function nativeStageOutputSchema(kind: StagePromptKind, promptVersion: PromptVersion = CURRENT_PROMPT_VERSION, options?: { readonly plantLedger?: boolean; readonly hookRotation?: boolean; readonly sceneCast?: boolean; readonly characterReview?: boolean; readonly legacyReferenceDigest?: boolean }): ObjectJsonSchema {
  const plantsOn = promptVersion >= 15 && options?.plantLedger !== false
  const hookOn = promptVersion >= 15 && options?.hookRotation !== false
  const sceneOn = promptVersion >= 15 && options?.sceneCast !== false
  const characterOn = promptVersion >= 15 && options?.characterReview !== false
  const chapterOutlinePublished = hookOn && sceneOn ? chapterOutlineSchemaV15Cast : hookOn ? chapterOutlineSchemaV15 : sceneOn ? chapterOutlineSchemaCast : chapterOutlineSchemaV7
  // Version 20 adds the scene dramatic skeleton and the chapter cliffhanger to whichever version-15/7 shape the
  // switches select. Versions 1–19 never publish them.
  const chapterOutlinePublishedV20 = hookOn && sceneOn ? chapterOutlineSchemaV20HookCast : hookOn ? chapterOutlineSchemaV20Hook : sceneOn ? chapterOutlineSchemaV20Cast : chapterOutlineSchemaV20
  // Version 23 adds the per-scene `payoff` on top of the version-20 shape. Versions 1–22 never publish it.
  const chapterOutlinePublishedV23 = hookOn && sceneOn ? chapterOutlineSchemaV23HookCast : hookOn ? chapterOutlineSchemaV23Hook : sceneOn ? chapterOutlineSchemaV23Cast : chapterOutlineSchemaV23
  // Version 26 adds optional per-scene `atmosphere` and `innerBeat` on top of the version-23 shape. Versions 1–25 never publish them.
  const chapterOutlinePublishedV26 = hookOn && sceneOn ? chapterOutlineSchemaV26HookCast : hookOn ? chapterOutlineSchemaV26Hook : sceneOn ? chapterOutlineSchemaV26Cast : chapterOutlineSchemaV26
  const continuityPublishedV15 = plantsOn && hookOn ? continuitySchemaV15 : plantsOn ? continuitySchemaPlants : hookOn ? continuitySchemaHook : continuitySchemaV14
  const continuityPublishedV26 = plantsOn && hookOn ? StageOutputSchemas.continuity : plantsOn ? continuitySchemaV26Plants : hookOn ? continuitySchemaV26Hook : continuitySchemaV26
  const snapshotPublishedV15 = plantsOn && hookOn ? continuitySnapshotSchemaV15 : plantsOn ? continuitySnapshotSchemaPlants : hookOn ? continuitySnapshotSchemaHook : continuitySnapshotSchemaV14
  const snapshotPublishedV26 = plantsOn && hookOn ? StageOutputSchemas['continuity-snapshot'] : plantsOn ? continuitySnapshotSchemaV26Plants : hookOn ? continuitySnapshotSchemaV26Hook : continuitySnapshotSchemaV26
  const schema = kind === 'book-outline'
    ? promptVersion >= 25 ? bookOutlineSchemaV25 : promptVersion >= 24 ? bookOutlineSchemaV24 : promptVersion >= 7 ? bookOutlineSchemaV7 : bookOutlineSchemaLegacy
    : kind === 'chapter-outline'
      ? promptVersion >= 26 ? chapterOutlinePublishedV26
        : promptVersion >= 23 ? chapterOutlinePublishedV23
        : promptVersion >= 20 ? chapterOutlinePublishedV20
          : promptVersion >= 15 ? chapterOutlinePublished
            : promptVersion >= 7 ? chapterOutlineSchemaV7
              : promptVersion === 1 ? chapterOutlineSchemaV1 : chapterOutlineSchemaLegacy
      : kind === 'review' && characterOn ? reviewParagraphSchemaV15
        : kind === 'review' && promptVersion >= 13 ? reviewParagraphSchemaV13
        : kind === 'review' && promptVersion >= 12 ? reviewParagraphSchemaV11
          : kind === 'review' && promptVersion >= 8 ? reviewParagraphSchemaV8
            : kind === 'review' && promptVersion >= 7 ? reviewParagraphSchema
              : kind === 'continuity' && promptVersion < 9 ? continuitySchemaLegacy
                : kind === 'continuity' ? (promptVersion >= 26 ? continuityPublishedV26 : continuityPublishedV15)
                  : kind === 'continuity-snapshot' ? (promptVersion >= 26 ? snapshotPublishedV26 : snapshotPublishedV15)
                    // The body-polish stage returns the identical scene-array body shape.
                    : kind === 'polish' ? StageOutputSchemas.body
                      : StageOutputSchemas[kind]
  const projected = projectNativeStageSchema(z.toJSONSchema(schema, { io: 'input' }))
  // Versions 1–15 keep publishing their exact artifact-reference pattern; eight-character ids arrive with version 16.
  const legacy = options?.legacyReferenceDigest !== false
  return promptVersion >= 16 ? projected : withLegacyArtifactIdPattern(projected, legacy)
}

/** @param code - g4 or g7. @returns Native object schema of that dimension's fixed checklist. */
export function openChecklistNativeSchema(code: OpenChecklistCode): ObjectJsonSchema {
  return projectNativeStageSchema(z.toJSONSchema(openChecklistModelSchema(code), { io: 'input' }))
}
