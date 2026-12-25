/** Zero-token pacing diagnostics separate crisp web fiction from info-dump walls, and reach the offline archive. */
import { describe, expect, it } from 'vitest'
import {
  appendPacingAdvisory, chapterPacingAdvisory, diagnoseNovelPacing, pacingGrade,
  type NovelDiagnosticsReport, type GoldenDimensionKey, type PacingChapterInput,
} from '../src/platform-diagnostics.ts'
import { assembleNovelArchive } from '../src/archive-model.ts'
import { renderNovelArchiveHtml } from '../src/archive-html.ts'

const NOVEL_ID = 'novel_13941dc3-e4ab-41d8-bedb-a176bfafabbc'

/** Three short-paragraph chapters with an opening conflict, dialogue, concrete numbers and a quote cliffhanger. */
const crispChapters: readonly PacingChapterInput[] = [
  {
    chapterNumber: 1,
    title: '雨夜签字',
    paragraphs: [
      '“签了它。”沈砚舟把离婚协议推过桌面，指尖压住最后一页，杯里的茶已经凉透。',
      '陆知微没动。她数了数桌上的三张纸，又看了一眼墙上的钟，离七点只剩四分钟。',
      '“三百万，够你下半辈子。”他抬眼看她，声音很轻，像在谈一笔旧账。',
      '她忽然笑了，从袖口抽出那根银针，扎进他虎口。',
      '“沈砚舟，你妈的病，只有我能治。”',
      '门外脚步声逼近，三个人堵住了门口。',
      '领头的男人把一张欠条拍在桌上：“今晚八点，要么还钱，要么交人。”',
      '陆知微没看欠条。她盯着沈砚舟的手背，那里浮起一道细小的青线。',
      '那根线她见过。十年前，母亲咽气那晚，手腕上也有同样一道。',
      '“谁让你来的？”她问。',
      '沈砚舟没有回答。他低下头，把离婚协议翻到最后一页，签上了自己的名字。',
      '签完，他把笔尖对准自己的掌心，扎了下去。',
      '血珠渗出来的瞬间，窗外的雨忽然停了。',
      '灯光暗下去时，她攥紧银针，回头问：“谁在外面？”',
    ],
  },
  {
    chapterNumber: 2,
    title: '旧宅药香',
    paragraphs: [
      '凌晨两点，陆知微推开旧宅的木门，门轴发出一声尖响。',
      '药味从里屋飘出来，混着潮湿的木头味，呛得她皱起眉。',
      '“你来晚了。”沈砚舟坐在灯下，手里捏着那张欠条，指节发白。',
      '她没有答话，弯腰捡起地上的碎瓷片，看见瓷底刻着一个熟悉的记号。',
      '那是青云宗的记号。十年前，她被逐出山门那晚，师父的袖口上也绣着同样的纹路。',
      '“这东西从哪来的？”她把瓷片拍在桌上。',
      '沈砚舟抬眼：“你妈的遗物。三年前有人送来的，附了一张字条。”',
      '字条上只有八个字：针还活着，人已经死了。',
      '陆知微的手指抖了一下。她掀开药箱，取出最底层那本旧册子。',
      '册子第一页写着母亲的名字，第二页却被人撕掉了。',
      '门外忽然传来汽车熄火的声音。',
      '她抬头看向窗户，玻璃上倒映出三道陌生的影子。',
      '“别开灯。”沈砚舟压低声音，伸手按住她的手腕。',
      '“来不及了。”她盯着门缝里透进来的冷光，轻声说，“他们找的是我。”',
      '门锁转动了一下，停住。',
      '“陆知微？”门外有人叫她的名字，声音很轻，却让她后背发凉。',
    ],
  },
  {
    chapterNumber: 3,
    title: '青囊旧案',
    paragraphs: [
      '门开了。站在最前面的老人穿一身灰布长衫，手里提着一只铜皮药箱。',
      '“十年不见，你的针法还是这么野。”老人把药箱放在桌上，发出一声闷响。',
      '陆知微认出他袖口的银线。那是宗门执法堂的标记，当年宣判她逐出师门的人里，就有他。',
      '“当年那具尸体，是你换走的？”她问。',
      '老人没有否认。他打开药箱，取出一份发黄的验尸记录，推到她面前。',
      '记录上写着母亲死于心脉骤停，落款日期却是母亲下葬后的第三天。',
      '“有人要你母亲的方子，也要她的命。”老人说，“我保下这半本册子，等了十年。”',
      '沈砚舟站在门边，忽然开口：“所以你们拿我岳母做饵，等我妻子回来？”',
      '老人看了他一眼，又看向陆知微：“你丈夫知道得比你多。”',
      '屋里安静下来。陆知微把验尸记录翻到最后一页，看见一个被反复描粗的名字。',
      '那是她自己的名字。',
      '“这份记录，是写给活人看的。”她把纸举到灯下，指尖压住那三个字。',
      '灯光透过纸背，浮出另一行被人擦掉的小字：青囊针法，最后一针，换命。',
      '她抬起头，盯住老人：“你们要的，是我妈的最后一针？”',
    ],
  },
]

/** Two chapters of uninterrupted world-building with no dialogue and a flat summary ending. */
const wallOfTextChapters: readonly PacingChapterInput[] = [
  {
    chapterNumber: 1,
    title: '大陆往事',
    paragraphs: [
      '据说这片大陆在千年以前只有一片荒原，后来出现了七个王国，它们为了争夺灵脉彼此征战，最终在北方定下了盟约。盟约规定每十年举行一次灵脉分配大会，由各王国的长老共同裁定份额，份额的多少决定了接下来十年的国力强弱。为了维持这套秩序，各国共同建立了一座议事城，议事城分为内城、外城和地下的灵脉厅，内城居住各国家族，外城居住商队与流民，地下的灵脉厅则保存着历代的盟约石碑。石碑之上刻着一条又一条规则，规则的内容据说是由最早的七位盟主共同拟定，后来又经过无数次修订，如今已经很少有人能够完整读完。这套制度运行了很长时间，期间也发生过几次叛乱，但都被镇压下去，历史书上把这段时间称为盟约时代。盟约时代一共延续了九百多年，直到一位名叫玄祁的少年从北方荒原走出来，历史才翻开了新的一页。玄祁出生在一个普通的牧民家庭，父母早亡，靠替商队放牧为生。他从小就听老人讲盟约的故事，也听商队讲南方的富庶。没有人知道他后来会成为改变整片大陆的人，也没有人记得他第一次走进议事城时穿的是一件补了三次的旧袍子。',
      '根据后世的记载，玄祁在议事城登记身份的时候，负责登记的书吏正在打瞌睡，只随手写下了一个符号，这个符号后来被史官解释成命运的选择。玄祁被分到外城最破旧的一间屋子，屋子漏雨，夜里能听见隔壁铁匠铺的锤声。他在那里住了三年，白天替人搬运灵脉石，晚上借灯读书。灵脉石很重，一块就有三十斤，搬运的人一天要走上百趟，工钱却只够买两个粗面饼。玄祁没有抱怨，他把每一块石头上刻的编号都记下来，慢慢地，他摸清了灵脉石的来路和去处。第四年，他攒够了钱，买通了一名管事，进了地下的灵脉厅。灵脉厅的走廊很长，两侧点着长明灯，灯光照在石碑上，把那些古老的文字照得清清楚楚。玄祁在石碑前站了很久，最后只抄走了一小段文字。',
    ],
  },
  {
    chapterNumber: 2,
    title: '盟约讲解',
    paragraphs: [
      '玄祁抄走的那段文字，后来被学者们称为第一盟约，它规定了灵脉的归属、分配和使用方式，也规定了违背盟约的人要受到的惩罚。第一盟约的文句很古老，很多字在今天已经不用了，学者们为了解释它，写了上百种注本，其中最权威的一种是南部书院编撰的盟约集注。盟约集注一共有十二卷，前六卷解释文句，后六卷记录历代案例。案例里最著名的一件，是三百年前一位长老私自动用灵脉，被各国共同废去修为，流放到北方荒原。北方的荒原没有灵脉，也没有城镇，被流放的人大多活不过三年。那位长老却活了十二年，还在荒原上留下了一部手记。手记后来被人发现，成了研究盟约时代的重要材料。手记里提到一种叫做换命针的针法，据说能把自己的寿命换给别人，但代价极大。学者们争论了很多年，有人认为换命针只是传说，有人认为它真的存在，还有人认为它属于禁忌，不应该再被研究。玄祁读到这些记载时，还只是一个搬石头的少年，他并不知道，自己将来会被卷进这场争论。',
      '就这样，他把这套传承的来龙去脉讲完了，屋里安静下来，众人各自回房睡下。',
    ],
  },
]

function dimension(report: NovelDiagnosticsReport, key: GoldenDimensionKey) {
  const found = report.goldenThree?.dimensions.find(item => item.key === key)
  if (found === undefined) throw new Error(`missing dimension ${key}`)
  return found
}

describe('Golden Three Chapters 4D', () => {
  it('scores crisp web fiction highly and stays deterministic', () => {
    const report = diagnoseNovelPacing(crispChapters)
    expect(report.chapterCount).toBe(3)
    expect(report.hanChars).toBeGreaterThan(800)
    if (report.goldenThree === null) throw new Error('expected a Golden Three report')
    expect(report.goldenThree.complete).toBe(true)
    expect(report.goldenThree.chapterNumbers).toEqual([1, 2, 3])
    expect(report.goldenThree.dimensions.map(item => item.key)).toEqual(['openingHook', 'conflictMomentum', 'expositionDensity', 'chapterEndHook'])
    expect(dimension(report, 'openingHook').score).toBeGreaterThanOrEqual(80)
    expect(dimension(report, 'openingHook').grade).toBe('优秀')
    expect(dimension(report, 'conflictMomentum').score).toBeGreaterThanOrEqual(80)
    expect(dimension(report, 'expositionDensity').grade).toBe('优秀')
    expect(dimension(report, 'expositionDensity').detail).toContain('未见超过 220 字')
    expect(dimension(report, 'chapterEndHook').score).toBeGreaterThanOrEqual(60)
    expect(report.goldenThree.grade).toBe('优秀')
    expect(report.grade).toBe('优秀')
    expect(JSON.stringify(diagnoseNovelPacing(crispChapters))).toBe(JSON.stringify(report))
  })

  it('keeps mobile readability high for short paragraphs, dialogue and real cliffhangers', () => {
    const report = diagnoseNovelPacing(crispChapters)
    expect(report.readability.shortParagraphRatio).toBeGreaterThanOrEqual(0.6)
    expect(report.readability.dialogueRatio).toBeGreaterThanOrEqual(0.15)
    expect(report.readability.chapterEndHookRate).toBeGreaterThanOrEqual(0.6)
    expect(report.readability.averageParagraphHan).toBeLessThanOrEqual(120)
    expect(report.readability.longestParagraphHan).toBeLessThanOrEqual(220)
    expect(report.readability.grade).toBe('优秀')
    for (const chapter of report.chapters) expect(chapter.endHookScore, `chapter ${chapter.chapterNumber}`).toBeGreaterThanOrEqual(60)
    expect(report.chapters.map(chapter => chapter.chapterNumber)).toEqual([1, 2, 3])
    expect(report.suggestions.length).toBeGreaterThanOrEqual(2)
    expect(report.suggestions.length).toBeLessThanOrEqual(5)
    expect(chapterPacingAdvisory(crispChapters[0]!)).toEqual([])
  })

  it('flags info-dump walls and flat endings with concrete Chinese suggestions', () => {
    const report = diagnoseNovelPacing(wallOfTextChapters)
    expect(report.chapterCount).toBe(2)
    if (report.goldenThree === null) throw new Error('expected a partial Golden Three report')
    expect(report.goldenThree.complete).toBe(false)
    expect(dimension(report, 'openingHook').grade).toBe('待优化')
    expect(dimension(report, 'expositionDensity').grade).toBe('待优化')
    expect(dimension(report, 'expositionDensity').score).toBeLessThanOrEqual(40)
    expect(dimension(report, 'chapterEndHook').grade).toBe('待优化')
    expect(dimension(report, 'openingHook').detail).toContain('背景铺陈')
    expect(report.grade).toBe('待优化')
    expect(report.readability.shortParagraphRatio).toBeLessThan(0.6)
    expect(report.readability.dialogueRatio).toBe(0)
    expect(report.readability.chapterEndHookRate).toBe(0)
    const first = report.chapters[0]
    if (first === undefined) throw new Error('expected chapter metrics')
    expect(first.denseExpositionParagraphs).toBeGreaterThanOrEqual(2)
    expect(first.longestParagraphHan).toBeGreaterThanOrEqual(220)
    expect(report.chapters[1]?.endHookScore).toBeLessThan(60)
    expect(report.suggestions.length).toBeGreaterThanOrEqual(2)
    expect(report.suggestions.length).toBeLessThanOrEqual(5)
    expect(report.suggestions.some(item => item.includes('说明段'))).toBe(true)
    expect(report.suggestions.some(item => item.includes('短段比例'))).toBe(true)
    expect(report.suggestions.some(item => /第\d+章/u.test(item))).toBe(true)
    const advisory = chapterPacingAdvisory(wallOfTextChapters[1]!)
    expect(advisory.length).toBeGreaterThanOrEqual(1)
    expect(advisory.length).toBeLessThanOrEqual(2)
    expect(advisory.some(item => item.includes('章末'))).toBe(true)
    expect(appendPacingAdvisory('修复指令', advisory)).toContain(advisory[0]!)
    expect(appendPacingAdvisory('修复指令', [])).toBe('修复指令')
  })
})

describe('partial and empty input', () => {
  it('returns an empty report without throwing', () => {
    const report = diagnoseNovelPacing([])
    expect(report.chapterCount).toBe(0)
    expect(report.hanChars).toBe(0)
    expect(report.goldenThree).toBeNull()
    expect(report.chapters).toEqual([])
    expect(report.suggestions).toEqual([])
    expect(report.grade).toBe('待优化')
  })

  it('measures one chapter without pretending chapters 2 and 3 exist', () => {
    const report = diagnoseNovelPacing([crispChapters[0]!])
    expect(report.chapterCount).toBe(1)
    expect(report.chapters).toHaveLength(1)
    if (report.goldenThree === null) throw new Error('expected a partial Golden Three report')
    expect(report.goldenThree.complete).toBe(false)
    expect(report.goldenThree.chapterNumbers).toEqual([1])
    expect(report.goldenThree.dimensions).toHaveLength(4)
    expect(report.suggestions.length).toBeGreaterThanOrEqual(2)
    expect(report.suggestions.length).toBeLessThanOrEqual(5)
    expect(report.readability.chapterWordConsistency).toBe(1)
    expect(report.readability.pacingTrend).toBe('平稳')
  })

  it('sorts out-of-order chapters and reaches a partial report from chapter 5', () => {
    const report = diagnoseNovelPacing([
      { chapterNumber: 2, paragraphs: ['第二段。'] },
      { chapterNumber: 1, paragraphs: ['第一段。'] },
    ])
    expect(report.chapters.map(chapter => chapter.chapterNumber)).toEqual([1, 2])
    if (report.goldenThree === null) throw new Error('expected a Golden Three report')
    expect(report.goldenThree.chapterNumbers).toEqual([1, 2])
    const later = diagnoseNovelPacing([{ chapterNumber: 5, paragraphs: ['第五章。'] }])
    expect(later.goldenThree?.chapterNumbers).toEqual([5])
    expect(later.goldenThree?.complete).toBe(false)
  })

  it('grades boundaries predictably', () => {
    expect(pacingGrade(89)).toBe('优秀')
    expect(pacingGrade(60)).toBe('良好')
    expect(pacingGrade(59)).toBe('待优化')
  })
})

describe('offline archive integration', () => {
  it('assembles diagnostics for published chapters and renders the panel', () => {
    const model = assembleNovelArchive({
      novelId: NOVEL_ID,
      title: '雾港旧针',
      chapters: crispChapters.map(chapter => ({
        chapterNumber: chapter.chapterNumber,
        title: chapter.title ?? '',
        wordCount: 3200,
        scenes: [{ id: `s${chapter.chapterNumber}`, paragraphs: chapter.paragraphs ?? [] }],
      })),
    })
    expect(model.diagnostics).not.toBeNull()
    expect(model.diagnostics?.chapterCount).toBe(3)
    expect(model.diagnostics?.goldenThree?.complete).toBe(true)
    const html = renderNovelArchiveHtml(model)
    expect(html).toContain('id="diagnostics"')
    expect(html).toContain('创作体检与节奏诊断')
    expect(html).toContain('零 token · 本地统计')
    expect(html).toContain('开篇钩子')
    expect(html).toContain('冲突推进')
    expect(html).toContain('灌输密度')
    expect(html).toContain('章末悬念')
    expect(html).toContain('短段比例')
    expect(html).toContain('对话占比')
    expect(html).toContain('非视觉感官')
    expect(html).toContain('内心停顿')
    expect(html).toContain('章末钩子率')
    expect(html).toContain('优化建议')
    expect(html).toContain('查看逐章体检')
    expect(html).toContain('雨夜签字')
    expect(html).toContain('.dx-meter')
    // No diagnostics panel when nothing has been published.
    const empty = assembleNovelArchive({ novelId: NOVEL_ID, title: '雾港旧针' })
    expect(empty.diagnostics).toBeNull()
    const emptyHtml = renderNovelArchiveHtml(empty)
    expect(emptyHtml).not.toContain('创作体检与节奏诊断')
    expect(emptyHtml).not.toContain('id="diagnostics"')
    expect(emptyHtml).toContain('正文尚未发布')
  })

  it('escapes hostile chapter titles inside the diagnostics panel', () => {
    const model = assembleNovelArchive({
      novelId: NOVEL_ID,
      title: '雾港旧针',
      chapters: [{ chapterNumber: 1, title: '</script><b>夜航</b>', scenes: [{ id: 's1', paragraphs: crispChapters[0]!.paragraphs ?? [] }] }],
    })
    const html = renderNovelArchiveHtml(model)
    expect(html).not.toContain('</script><b>夜航</b>')
    expect(html).toContain('&lt;/script&gt;&lt;b&gt;夜航&lt;/b&gt;')
  })

  it('gives bidirectional advice for dialogue-heavy scripts and exempts sensory/interior paragraphs from dense exposition', () => {
    const scriptChapter = {
      chapterNumber: 1,
      title: '纯对白',
      paragraphs: [
        '“你今天必须签字。”赖长顺说。',
        '“我不签。”周砚回答。',
        '“不签我就把你举报到管理处，明天让你清场走人。”赖长顺冷笑。',
        '“你凭什么压我九块钱一斤，行价明明是三十一！”周砚反问。',
        '“凭我在这条街干了十年，凭你现在账上连两千块都拿不出来。”赖长顺说。',
        '“好，那咱们三天后走着瞧，你看我凑不凑得齐这三万块？”周砚问。',
      ],
    }
    const scriptReport = diagnoseNovelPacing([scriptChapter])
    expect(scriptReport.readability.dialogueRatio).toBeGreaterThan(0.35)
    expect(scriptReport.suggestions.some(item => item.includes('偏像对白剧本'))).toBe(true)
    expect(chapterPacingAdvisory(scriptChapter).some(item => item.includes('高于 35%'))).toBe(true)

    const texturedLongParagraph =
      '九点不到，太阳翻过对面招牌把彩钢瓦晒得噼啪轻响，空气里拧着铜锈发酸、机油发腻和受潮纸壳闷出来的馊气。' +
      '周砚手心全是汗，指尖碰到那张薄纸时把边角洇得发软，胃里空得直抽，腰眼一阵阵发酸。' +
      '这才是最憋屈的地方，要是对方血口喷人他还能跳起来骂娘，偏偏四条里条条都是实话，偏偏挑在他刚被搬空家底的时候贴到头上。' +
      '他忽然想起被裁那天，人事把协议推到面前客客气气说大家都体面，电梯一层层往下停却没一个熟人跟他说话，如今他剩下的也就这点体面了。'
    const texturedReport = diagnoseNovelPacing([{
      chapterNumber: 1,
      paragraphs: [
        texturedLongParagraph,
        '“周老板，二十二一斤，卖不卖？”赖长顺敲着回执问。',
      ],
    }])
    expect(texturedReport.chapters[0]?.denseExpositionParagraphs).toBe(0)
    expect(texturedReport.chapters[0]?.nonVisualSensoryHits).toBeGreaterThanOrEqual(4)
    expect(texturedReport.chapters[0]?.interiorityBlocks).toBeGreaterThanOrEqual(1)
  })
})
