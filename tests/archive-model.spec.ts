/** Archive extraction stays readable when later stages have not been adopted. */
import { expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { join } from 'node:path'
import { parseRequestId } from '../src/contracts.ts'
import { assembleNovelArchive, buildNovelArchiveModel, detectArchiveTheme } from '../src/archive-model.ts'
import { archiveRelationshipFixture } from './support/archive-relationship-fixture.ts'
import { useStorage } from './support/storage.ts'

const limits = { maxArtifactBytes: 4096, maxReadChars: 64 }

it('detects a paper palette without throwing on an empty brief', () => {
  expect(detectArchiveTheme(['青囊赘婿', '神医赘婿在都市行医'])).toBe('qing')
  expect(detectArchiveTheme(['朝堂权谋'])).toBe('vermilion')
  expect(detectArchiveTheme(['异世冒险'])).toBe('amber')
  expect(detectArchiveTheme(['海城商战'])).toBe('slate')
  expect(detectArchiveTheme([''])).toBe('qing')
})

it('assembles a partial novel without inventing missing stages', () => {
  const model = assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '  ', briefText: '只有一句简介。' })
  expect(model.title).toBe('未命名小说')
  expect(model.synopsis).toBe('只有一句简介。')
  expect(model.settings).toEqual([])
  expect(model.bookOutline).toBeNull()
  expect(model.chapterOutlines).toEqual([])
  expect(model.chapters).toEqual([])
  expect(model.relationships.nodes).toEqual([])
  expect(model.stats.publishedWords).toBe(0)
})

it('marks fulfilled outline obligations and keeps relationship edges that name known people', () => {
  const model = assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '雾港',
    settings: [{ code: 'e1', markdown: '姓名：林澜', facts: [{ id: 'name', statement: '林澜守港。' }] }],
    bookOutline: {
      revision: 2,
      contentMarkdown: '林澜追查雾港。',
      chapters: [{ chapterNumber: 1, title: '夜航', purpose: '发现日志', obligations: [{ id: 'log', description: '找到失踪日志' }, { id: 'f1', description: '伏笔：灯塔旧伤' }] }],
    },
    satisfiedObligationIds: ['log'],
    relationships: {
      source: '第 1 章',
      nodes: [{ id: 'lin', name: '林澜', role: '主角', state: '已登船', hero: true }, { id: 'guest', name: '客人', role: '过客', state: '离开' }],
      edges: [{ a: 'lin', b: 'missing', type: '忽略', state: '' }, { a: 'lin', b: 'guest', type: '问答', state: '客人没有留下名字' }],
    },
  })
  expect(model.settings[0]).toMatchObject({ code: 'e1', title: '主角设定', dependencies: ['a1', 'a2'] })
  expect(model.bookOutline?.obligations.map(item => [item.id, item.status])).toEqual([['log', 'satisfied'], ['f1', 'open']])
  expect(model.relationships.edges).toEqual([{ id: 'lin-guest', a: 'lin', b: 'guest', type: '问答', state: '客人没有留下名字' }])
  expect(model.relationships.nodes.find(item => item.id === 'lin')?.hero).toBe(true)
})

it('reads a fresh novel from the writing service without throwing', async () => {
  const harness = await useStorage('json', limits)
  const actor = { workspace: join(harness.root, 'author'), sessionId: brandString<SessionId>('session-archive') }
  const novel = await harness.service.createNovel(actor, { requestId: parseRequestId('archive-novel'), title: '青囊赘婿', brief: '一位隐世医修在海城行医。' })
  const model = buildNovelArchiveModel(harness.service, actor, novel.id, { modelLabel: '测试模型', updatedAt: '2026-09-24' })
  expect(model).toMatchObject({ novelId: novel.id, title: '青囊赘婿', genreTheme: 'qing', modelLabel: '测试模型', updatedAt: '2026-09-24', bookOutline: null })
  expect(model.synopsis).toContain('隐世医修')
  expect(model.chapters).toEqual([])
})

it('extracts the hero, concrete identities and per-person relationship edges from real-shaped settings', () => {
  const model = assembleNovelArchive(archiveRelationshipFixture())
  const people = new Map(model.relationships.nodes.map(person => [person.name, person]))
  expect(people.get('陈稳')).toMatchObject({ hero: true, role: '主角' })
  expect(people.get('陈稳')?.role).not.toBe('情感线')
  expect(people.get('云望舒')?.role).toBe('掌门')
  expect(people.get('韩铁衣')?.role).toBe('执法长老')
  expect(people.get('苏清鸢')?.role).toBe('首席弟子')
  expect(people.get('沈丹青')?.role).toBe('丹堂长老')
  expect(people.get('王掌柜')?.role).toBe('青石镇杂货商')
  expect(model.relationships.nodes.length).toBeGreaterThanOrEqual(6)
  expect(model.relationships.edges.length).toBeGreaterThanOrEqual(5)
  const nameOf = new Map(model.relationships.nodes.map(person => [person.id, person.name]))
  const pairOf = (left: string, right: string) => [left, right].sort().join(' / ')
  const pairs = new Set(model.relationships.edges.map(edge => pairOf(nameOf.get(edge.a) ?? '', nameOf.get(edge.b) ?? '')))
  for (const expected of [
    ['陈稳', '云望舒'], ['陈稳', '韩铁衣'], ['陈稳', '苏清鸢'],
    ['陈稳', '沈丹青'], ['陈稳', '王掌柜'], ['云望舒', '韩铁衣'],
  ] as const) {
    expect(pairs.has(pairOf(expected[0], expected[1]))).toBe(true)
  }
  for (const edge of model.relationships.edges) {
    expect(edge.type.length).toBeGreaterThan(0)
    expect([...edge.type].length).toBeLessThanOrEqual(16)
    expect(edge.state.length).toBeGreaterThan(0)
  }
})
