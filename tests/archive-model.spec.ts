/** Archive extraction stays readable when later stages have not been adopted. */
import { expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { join } from 'node:path'
import { parseRequestId } from '../src/contracts.ts'
import { assembleNovelArchive, buildNovelArchiveModel, detectArchiveTheme, extractHeroSynopsis } from '../src/archive-model.ts'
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

it('keeps only the 一句话故事 section out of a full bracketed brief', () => {
  const hook = '少年周砚带着一枚旧铜镜，从烬海孤岛一路走向王城，只为洗清父辈被泼下的污名。'
  const brief = [
    '【书名】烬海行记',
    '【类型与基调】异世奇幻冒险，节奏明快，热血爽文。',
    `【一句话故事】${hook}`,
    '【主角】周砚，渔村少年，性子执拗，最怕别人叫他“药罐子”。',
    '【金手指与代价】旧铜镜能映出他人在意的事，代价是每照一次就忘掉一段自己的记忆。',
    '【分卷方向】第一卷从孤岛起航，第二卷入王城。',
  ].join('\n\n')
  const model = assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '烬海行记', briefText: brief })
  expect(model.synopsis).toBe(hook)
  expect(model.synopsis).not.toContain('【')
  expect(model.synopsis).not.toContain('烬海行记')
  expect(model.synopsis).not.toContain('渔村少年')
  expect(model.synopsis).not.toContain('忘掉')
  expect(model.synopsis).not.toContain('分卷方向')
  expect([...model.synopsis].length).toBeLessThanOrEqual(220)
  // 异世奇幻冒险 only exists in 【类型与基调】, so detecting amber proves the full brief is still inspected.
  expect(model.genreTheme).toBe('amber')
  expect(detectArchiveTheme(['烬海行记', hook])).toBe('qing')
})

it('extracts the 一句话故事 from an inline single-line brief without leaking later sections', () => {
  const brief = '【书名】青囊赘婿【类型与基调】都市医疗爽文，轻松打脸【一句话故事】被宗门逐出的天才医修回到海城，靠一根银针替岳母治病，也替自己挣回脸面。【主角】陈稳，青云宗弃徒。【金手指与代价】青囊针法每次施针损耗寿元。'
  const model = assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '青囊赘婿', briefText: brief })
  expect(model.synopsis).toBe('被宗门逐出的天才医修回到海城，靠一根银针替岳母治病，也替自己挣回脸面。')
  expect(model.synopsis).not.toContain('【')
  expect(model.synopsis).not.toContain('青囊赘婿')
  expect(model.synopsis).not.toContain('青云宗弃徒')
  expect(model.synopsis).not.toContain('寿元')
})

it('reads markdown-labeled 一句话故事 sections', () => {
  expect(extractHeroSynopsis(undefined, '## 一句话故事\n\n被逐出宗门的医修回到海城，用一根银针撬动豪门。\n\n## 主角\n陈稳', undefined))
    .toBe('被逐出宗门的医修回到海城，用一根银针撬动豪门。')
  expect(extractHeroSynopsis(undefined, '**一句话故事**：赘婿医修靠一根银针翻盘。\n\n正文', undefined))
    .toBe('赘婿医修靠一根银针翻盘。')
  expect(extractHeroSynopsis(undefined, '一句话故事：赘婿医修靠一根银针翻盘。\n\n正文', undefined))
    .toBe('赘婿医修靠一根银针翻盘。')
  expect(extractHeroSynopsis(undefined, '一句话故事：赘婿医修翻盘。【主角】陈稳，青云宗弃徒。', undefined))
    .toBe('赘婿医修翻盘。')
  expect(extractHeroSynopsis(undefined, '【核心梗概】天才医修陈稳回海城行医。', undefined))
    .toBe('天才医修陈稳回海城行医。')
  expect(extractHeroSynopsis(undefined, '【故事梗概】少年医修被逐出宗门，十年后回城。', undefined))
    .toBe('少年医修被逐出宗门，十年后回城。')
  // The brief wins over an adopted book synopsis: its hook is what the author last wrote.
  expect(extractHeroSynopsis('旧简介。', '【一句话故事】新钩子。', '旧设定。')).toBe('新钩子。')
})

it('keeps a real 108-character 一句话故事 hook intact', () => {
  const hook = '被逐出青云宗的医修陈稳回到海城，成了岳母眼中最没用的赘婿；直到岳母病危那一夜，他捏着最后一根银针站上手术台，才发现青囊针法要用自己的寿元换别人的命。从此他替人看病也替人扛命，一步一步把丢掉的尊严与脸面全都重新捡回来。'
  expect([...hook].length).toBe(108)
  const model = assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '青囊赘婿', briefText: `【类型与基调】都市医疗爽文\n\n【一句话故事】${hook}\n\n【主角】陈稳，青云宗弃徒。` })
  expect(model.synopsis).toBe(hook)
})

it('condenses a long unstructured brief onto a sentence boundary', () => {
  const longBrief = [
    '海城入冬后的第一场雨落在长街上，陈稳背着旧药箱从巷口走来，鞋底踩过积水，灯影一盏一盏在他肩上碎开，他没有回头。',
    '十年前他被青云宗逐出山门时，师父只留下一句“别回头”，他真就没回头，一路走到这座谁也不认识他的城，把名字和过去一起埋进雨里。',
    '岳母的病拖了三个月，药钱一天比一天紧，妻子在灯下算账算到很晚，他在门外站着，把最后一根银针捏得发烫，却始终不敢推门进去。',
    '那晚他第一次在陌生人面前亮出青囊针法，针落下去的时候，他听见自己寿元被抽走的声音，也听见满屋子人倒吸凉气，然后是一声压不住的哭。',
    '雨停的时候天已经蒙蒙亮，他收针起身，窗外有人挑着担子走过长街，他忽然想起师父说过的话：医者救人，先要认命。',
    '他把药箱扣好，站在门槛上看了很久那条湿漉漉的长街，然后转身回屋，替岳母掖好被角，像什么都没有发生过一样。',
  ].join('')
  expect([...longBrief].length).toBeGreaterThan(300)
  const model = assembleNovelArchive({ novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc', title: '海城旧事', briefText: longBrief })
  expect([...model.synopsis].length).toBeLessThanOrEqual(181)
  expect(model.synopsis.endsWith('。')).toBe(true)
  expect(model.synopsis).not.toContain('…')
  expect(longBrief.startsWith(model.synopsis)).toBe(true)
})

it('condenses a long book-outline synopsis onto a sentence boundary', () => {
  const longSynopsis = [
    '陈稳被逐出青云宗那天，海城正下着十年不遇的大雨，他背着药箱站在码头上，谁也没有来接他，只有风把雨水一阵阵吹进领口。',
    '他把最后一根银针收进袖口，转身走进雨里，从此不再是青云宗最年轻的丹修，只是海城巷子里的一个赤脚医生，靠一门手艺换一日三餐。',
    '岳母的病一天重过一天，药钱压得人喘不过气，妻子在灯下算账，他在门外站到天亮，终于决定亮出那套本不该再用的青囊针法。',
    '第一针落下去时他就知道，这身医术救得了别人，却救不了自己，因为每一次施针都要从寿元里扣走一天，谁也替不了他，他也不想让谁替。',
    '后来海城的人都说巷子里住着一位怪医，诊金随缘，只收旧书，没有人知道他在深夜里数过自己还剩多少日子，也没有人问过。',
    '直到很多年后，才有人在码头边的一本旧账册里，翻到一行褪色的字：此人医过一城，未曾医过自己。',
  ].join('')
  expect([...longSynopsis].length).toBeGreaterThan(300)
  const model = assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '雾港',
    bookOutline: { revision: 1, contentMarkdown: `主线：${longSynopsis}\n\n## 分卷\n第一卷：入港` },
  })
  expect(model.bookOutline?.synopsis).toBe(longSynopsis)
  expect([...model.synopsis].length).toBeLessThanOrEqual(181)
  expect(model.synopsis.endsWith('。')).toBe(true)
  expect(model.synopsis).not.toContain('…')
  expect(longSynopsis.startsWith(model.synopsis)).toBe(true)
})

it('leaves short synopses untouched', () => {
  expect(extractHeroSynopsis(undefined, '只有一句简介。', undefined)).toBe('只有一句简介。')
  expect(extractHeroSynopsis('一位隐世医修在海城行医。', undefined, undefined)).toBe('一位隐世医修在海城行医。')
  expect(extractHeroSynopsis(undefined, undefined, '一位隐世医修在海城行医。')).toBe('一位隐世医修在海城行医。')
  // A lone metadata section has no later section to protect, so its content is the only lead available.
  expect(extractHeroSynopsis(undefined, '【书名】青囊赘婿', undefined)).toBe('青囊赘婿')
  const model = assembleNovelArchive({
    novelId: 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc',
    title: '青囊赘婿',
    bookOutline: { revision: 1, contentMarkdown: '一位隐世医修在海城行医。' },
  })
  expect(model.synopsis).toBe('一位隐世医修在海城行医。')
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
