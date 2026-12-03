/**
 * Version 18 is a prose-architecture change, not another negative prompt patch.
 * These cases pin the version-17 bytes, prove each version-18 stage carries its new contract, prove the host rejects a
 * fifth chapter scene for a version-18 run while a version-17 run keeps it, and prove length repair deepens one or two
 * scenes instead of rescaling every scene.
 */
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { buildStagePrompt } from '../src/stage-prompts.ts'
import { StageOutputSchemas } from '../src/stage-output.ts'
import { useWritingFixture } from './support/writing-fixture.ts'

const base = {
  novelId: 'novel_00000000-0000-4000-8000-000000000000' as never,
  inputs: [{ artifactId: 'artifact_00000000-0000-4000-8000-000000000001' as never, sha256: '0'.repeat(64), kind: 'settings', chars: 10 }],
  task: '{"x":1}',
  requirements: ['r1'],
}
const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')
const v17 = { ...base, promptVersion: 17 as const }
const v18 = { ...base, promptVersion: 18 as const }

/**
 * SHA-256 of the four version-17 prompts for this request. Version 18 must change none of them: its new text is gated on
 * version 18 and later, so a resumed version-17 run still rebuilds exactly these bytes.
 */
const frozenV17 = {
  'book-outline': '2fa3f07cc8cf3aa9d7fb40afad382dbb948762f2d341cf5820bf8da061e14c84',
  'chapter-outline': '912662f574518306d37f0d6c5916c5704ac4c6f28af0e8a55b47b9173be6f34d',
  body: 'a0c01bb4531be819a0a662613a566567fb0786b596915426871faa49072fac25',
  review: 'c029c9d952d491d4fd8b72366a7a617ae1f746da78d828c018d1b36d8bd528a9',
} as const

it('keeps every version-17 outline, body and body-review prompt byte-identical to its historical text', () => {
  expect(sha256(buildStagePrompt({ ...v17, kind: 'book-outline' }))).toBe(frozenV17['book-outline'])
  expect(sha256(buildStagePrompt({ ...v17, kind: 'chapter-outline' }))).toBe(frozenV17['chapter-outline'])
  expect(sha256(buildStagePrompt({ ...v17, kind: 'body' }))).toBe(frozenV17.body)
  expect(sha256(buildStagePrompt({ ...v17, kind: 'review', reviewedKind: 'body' }))).toBe(frozenV17.review)
  // The version-17 contract still carries the sentences version 18 replaces, which is what makes the freeze meaningful.
  const body = buildStagePrompt({ ...v17, kind: 'body' })
  expect(body).toContain('one sentence of four Han characters or fewer per six sentences')
  expect(body).toContain('Show the story, never the author’s reasoning')
  expect(body).not.toContain('老将军坐在堂上没抬头')
  expect(buildStagePrompt({ ...v17, kind: 'review', reviewedKind: 'body' })).not.toContain('不卡字幕')
  // No version-18 sentence leaks into any frozen version-17 stage.
  const frozen = [
    buildStagePrompt({ ...v17, kind: 'book-outline' }),
    buildStagePrompt({ ...v17, kind: 'chapter-outline' }),
    body,
    buildStagePrompt({ ...v17, kind: 'review', reviewedKind: 'body' }),
  ]
  for (const text of frozen) for (const marker of ['结果级必做事件', '2–4 个大场', '世界与配角写', '不卡字幕', '老将军坐在堂上']) expect(text).not.toContain(marker)
})

it('plans 3–5 outcome-level obligations per chapter and forbids the mechanical audit formula on version 18', () => {
  const book = buildStagePrompt({ ...v18, kind: 'book-outline' })
  expect(book).toContain('每章只规划 3–5 条结果级必做事件（obligations）')
  expect(book).toContain('本章必须达成的状态变化或关键转折')
  expect(book).toContain('不要写过程中的细碎动作')
  expect(book).toContain('严禁出现「每场必须落一个可复算数字」')
  expect(book).toContain('机械审计公式')
  // The rule is outline-scoped: it must not leak into the body stage.
  expect(buildStagePrompt({ ...v18, kind: 'body' })).not.toContain('3–5 条结果级必做事件')
})

it('plans 2–4 substantial scenes per chapter and names the host ceiling on version 18', () => {
  const chapter = buildStagePrompt({ ...v18, kind: 'chapter-outline' })
  expect(chapter).toContain('每章只规划 2–4 个大场（scenes，宿主硬上限 4 场')
  expect(chapter).toContain('宿主硬上限 4 场')
  expect(chapter).toContain('约 900–1500 字')
  expect(chapter).toContain('多条义务合并进同一大场')
  expect(chapter).toContain('不要把错位笑点写成路人翻译台词')
  expect(chapter).toContain('不要写死「主角决定怎么收尾」的摘要句')
  expect(buildStagePrompt({ ...v17, kind: 'chapter-outline' })).not.toContain('2–4 个大场')
})

it('gives the version-18 body one positive Chinese craft brief in place of the old English patch stack', () => {
  const body = buildStagePrompt({ ...v18, kind: 'body' })
  // The six positive requirements: heavy world and cast, grounded narrative with precise contrast, dialogue folded into
  // action and pauses, no bystander subtitle, the hard line list, and the unrelated demonstration.
  expect(body).toContain('世界与配角写“重”、写“真”')
  expect(body).toContain('严禁降智捧哏')
  expect(body).toContain('九成（90%）扎实自然的叙事，一成（10%）精准的反差落地')
  expect(body).toContain('旁白不借用现代技术或金融术语打比方')
  expect(body).toContain('对话嵌进动作、停顿与心理拉扯')
  expect(body).toContain('严禁让路人或旁白当笑点字幕')
  expect(body).toContain('绝不从未来视角回顾')
  expect(body).toContain('若字数偏短，只深化最薄弱或最有戏的一两个大场，不按比例均匀注水')
  expect(body).toContain('【笔法示范·无关题材】老将军坐在堂上没抬头')
  expect(body).toContain('与本书无关，严禁照搬人物、情节或设定')
  // The version-16 short-sentence quota and the conflicting English patches are gone, not merely outranked.
  expect(body).not.toContain('one sentence of four Han characters or fewer per six sentences')
  expect(body).not.toContain('Show the story, never the author’s reasoning')
  expect(body).not.toContain('Keep the narration free of AI tone')
  expect(body).not.toContain('present want inside the choice')
  expect(body).not.toContain('The chapter outline’s constraints and scene actions are instructions for writing, not text')
  expect(body).not.toContain('deepen scene actions, character interiority or consequential dialogue')
  // The outer host contract and the switched host checks stay in place.
  expect(body).toContain('Produce the final value with the native structured_output tool')
  expect(body).toContain('TASK_DATA')
  expect(buildStagePrompt({ ...v18, kind: 'body', openingIn50: true, sceneCast: true, castInjection: true })).toContain('Chapter 1 must show a person, an event, and a conflict inside the first 50')
  expect(buildStagePrompt({ ...v18, kind: 'body', openingIn50: false, sceneCast: false })).not.toContain('Chapter 1 must show a person, an event, and a conflict inside the first 50')
})

it('asks a version-18 body review for hard facts first and refuses to fail a misread for missing subtitles', () => {
  const review = buildStagePrompt({ ...v18, kind: 'review', reviewedKind: 'body' })
  expect(review).toContain('先查硬事实')
  expect(review).toContain('人物性别与称谓')
  expect(review).toContain('关键物价、数字与换算')
  expect(review).toContain('时代穿帮词')
  expect(review).toContain('与前章已应用的事实是否连续')
  expect(review).toContain('pov-limited')
  expect(review).toContain('后来才知道')
  expect(review).toContain('不卡字幕')
  expect(review).toContain('只要对方后续的动作、停顿，或顺着歪理做出的决定让它在正文里成立，就算完成')
  expect(review).toContain('记为 advisory style，不能当作义务完成的证据')
  // The sentence is body-only, and version 17 keeps its previous review text.
  expect(buildStagePrompt({ ...v18, kind: 'review', reviewedKind: 'chapter-outline' })).not.toContain('不卡字幕')
  expect(buildStagePrompt({ ...v17, kind: 'review', reviewedKind: 'body' })).not.toContain('不卡字幕')
})

type Outline = Record<string, unknown> & {
  chapterNumber: number
  obligations: readonly { id: string; description: string }[]
  scenes: readonly { id: string; purpose: string; action: string; obligationIds: string[] }[]
}
/** Replace the plan's scene list with `count` scenes, keeping every obligation in the first scene. */
function withSceneCount(output: object, count: number): object {
  const outline = output as Outline
  return {
    ...outline,
    scenes: Array.from({ length: count }, (_, index) => ({
      id: `chapter-${outline.chapterNumber}-scene-${index + 1}`,
      purpose: `第${index + 1}场继续核对航标与潮位。`,
      action: `林澜在第${index + 1}场确认灯光信号，并把结果记入日志。`,
      obligationIds: index === 0 ? outline.obligations.map(item => item.id) : [],
    })),
  }
}
function appliedOutlineScenes(fixture: Awaited<ReturnType<typeof useWritingFixture>>, chapterNumber: number): number {
  const head = fixture.service.getManuscript(fixture.actor, fixture.novel.id).heads.find(item => item.target.kind === 'chapter-outline' && item.target.chapterNumber === chapterNumber)
  if (head === undefined) throw new Error('Chapter outline was not applied')
  return StageOutputSchemas['chapter-outline'].parse(JSON.parse(fixture.service.getArtifact(fixture.actor, { novelId: fixture.novel.id, artifactId: head.artifact.id }).text)).scenes.length
}

it('blocks a version-18 chapter outline with five scenes and repairs it to four', { timeout: 180_000 }, async () => {
  const fixture = await useWritingFixture({
    intervene(stage, output) {
      if (stage.kind !== 'chapter-outline' || stage.task?.chapterNumber !== 1) return output
      // First attempt: five planned scenes. The host must answer with the scene-cap repair sentence.
      if (stage.task.validationError == null) return withSceneCount(output, 5)
      // The repair is a complete outline again because a patch cannot remove a scene. Merge to four scenes.
      if (stage.task.validationError.includes(`allows at most ${4} scenes per chapter`)) return withSceneCount(output, 4)
      return output
    },
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 18, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  expect(outcome.value.promptVersion).toBe(18)
  const capped = [...fixture.stages.values()].filter(stage => stage.kind === 'chapter-outline' && (stage.task?.validationError ?? '').includes('allows at most 4 scenes per chapter'))
  expect(capped).toHaveLength(1)
  expect(capped[0]!.task!.validationError).toContain('Chapter outline has 5 scenes')
  expect(capped[0]!.task!.validationError).toContain('Merge adjacent beats into 2–4 substantial scenes')
  // The first candidate was rejected, so a second complete outline was generated and applied.
  expect(outcome.value.attempts.filter(attempt => attempt.key.startsWith('chapter-outline/1/candidate/') && !attempt.key.includes('/review')).length).toBe(2)
  expect(appliedOutlineScenes(fixture, 1)).toBe(4)
})

it('never applies the scene cap to a version-17 chapter outline with five scenes', { timeout: 180_000 }, async () => {
  const fixture = await useWritingFixture({
    intervene(stage, output) {
      if (stage.kind === 'chapter-outline' && stage.task?.chapterNumber === 1 && stage.task.validationError == null) return withSceneCount(output, 5)
      return output
    },
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 17, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  expect(outcome.value.promptVersion).toBe(17)
  expect([...fixture.stages.values()].filter(stage => stage.kind === 'chapter-outline' && stage.task?.validationError != null)).toEqual([])
  expect(outcome.value.attempts.filter(attempt => attempt.key.startsWith('chapter-outline/1/candidate/') && !attempt.key.includes('/review')).length).toBe(1)
  expect(appliedOutlineScenes(fixture, 1)).toBe(5)
})

it('repairs a short version-18 chapter by deepening one or two scenes instead of expanding every scene proportionally', { timeout: 180_000 }, async () => {
  const fixture = await useWritingFixture({
    intervene(stage, output) {
      if (stage.kind !== 'body' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
      const body = output as { scenes: { sceneId: string; text: string }[] }
      return { ...body, scenes: body.scenes.map(scene => ({ ...scene, text: [...scene.text].slice(0, 300).join('') })) }
    },
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 18, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  const repair = [...fixture.stages.values()].find(stage => stage.kind === 'body' && (stage.task?.validationError ?? '').includes('Story-counted words'))
  if (repair === undefined) throw new Error('The host did not request a length repair')
  expect(repair.task!.validationError).toContain('Deepen only the weakest or most dramatically charged one or two scenes')
  expect(repair.task!.validationError).toContain('do not stretch every scene proportionally')
  expect(repair.task!.validationError).toContain('Keep every sceneId and every required event')
  expect(repair.task!.validationError).not.toContain('expanding every scene proportionally')
})

it('keeps the version-17 length repair asking to expand every scene proportionally', { timeout: 180_000 }, async () => {
  const fixture = await useWritingFixture({
    intervene(stage, output) {
      if (stage.kind !== 'body' || stage.task?.chapterNumber !== 1 || stage.task.validationError != null) return output
      const body = output as { scenes: { sceneId: string; text: string }[] }
      return { ...body, scenes: body.scenes.map(scene => ({ ...scene, text: [...scene.text].slice(0, 300).join('') })) }
    },
  })
  const outcome = await fixture.run(exec => fixture.runner.start(exec, { ...fixture.input, promptVersion: 17, chapterCount: 1, throughChapter: 1 }))
  if (outcome.status === 'rejected') throw outcome.reason
  expect(outcome.value.status, outcome.value.error ?? '').toBe('completed')
  const repair = [...fixture.stages.values()].find(stage => stage.kind === 'body' && (stage.task?.validationError ?? '').includes('Story-counted words'))
  if (repair === undefined) throw new Error('The host did not request a length repair')
  expect(repair.task!.validationError).toContain('expanding every scene proportionally')
  expect(repair.task!.validationError).not.toContain('Deepen only the weakest')
})
