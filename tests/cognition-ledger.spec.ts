/** Deterministic character voice and cognition/information-asymmetry ledgers. No model call is involved. */
import { describe, expect, it } from 'vitest'
import { countHanChars } from '../src/body-text.ts'
import { buildBodyProsePrompt } from '../src/body-prose.ts'
import { parseCharacterSheet } from '../src/character-sheet.ts'
import { buildCognitionLedger, checkCognitionLeaks, checkVoiceViolations, extractVoiceProfiles, formatCognitionBrief, formatVoiceBrief, splitVoiceRules,
  COGNITION_BRIEF_MAX_HAN, COGNITION_CHECK, MAX_COGNITION_FINDINGS, MAX_VOICE_FINDINGS, VOICE_BRIEF_MAX_HAN, VOICE_CHECK,
  type CognitionLedger, type VoiceProfile,
} from '../src/cognition-ledger.ts'
import { appendVoiceCognitionFindings } from '../src/review-metrics.ts'

const coreHead = '| 角色 | 身份 | 欲望 | 恐惧 | 缺陷 | 误读框架 | 反差 | 出场章 |\n| --- | --- | --- | --- | --- | --- | --- | --- |'
const voiceHead = '| 角色 | 句式 | 专属词 | 称呼主角 | 自称 | 身体签 | 禁语 |\n| --- | --- | --- | --- | --- | --- | --- |'

function card(rows: readonly { readonly name: string; readonly lexicon: string; readonly forbidden: string }[]): string {
  return [
    coreHead,
    ...rows.map(row => `| ${row.name} | 剑修 | 证明自己 | 被无视 | 逞强 | 技艺 | 嘴上不服 | 1,2 |`),
    '',
    voiceHead,
    ...rows.map(row => `| ${row.name} | 短句，4-12 字 | ${row.lexicon} | 前辈 | 我 | 按剑 | ${row.forbidden} |`),
  ].join('\n')
}

function profile(overrides: Partial<VoiceProfile> & { readonly name: string }): VoiceProfile {
  const base: VoiceProfile = {
    name: overrides.name, syntax: '', lexicon: [], addressForProtagonist: '', selfReference: '', mannerism: '',
    forbidden: [], source: 'settings',
  }
  return { ...base, ...overrides }
}

describe('voice profiles', () => {
  it('reads the e5/e6 声纹表 before any settings fallback', () => {
    const sheet = parseCharacterSheet(card([
      { name: '云望舒', lexicon: '不服、试探', forbidden: '当众示弱、哭穷' },
      { name: '苏清鸢', lexicon: '账本、亏空', forbidden: '认输' },
    ]))
    const profiles = extractVoiceProfiles(['- 韩铁衣的口头禅是“本官在此”'], sheet)
    expect(profiles.map(item => [item.name, item.source])).toEqual([['云望舒', 'character-sheet'], ['苏清鸢', 'character-sheet']])
    expect(profiles[0]).toEqual({
      name: '云望舒', syntax: '短句，4-12 字', lexicon: ['不服', '试探'], addressForProtagonist: '前辈', selfReference: '我',
      mannerism: '按剑', forbidden: ['当众示弱', '哭穷'], source: 'character-sheet',
    })
    expect(profiles[1]?.forbidden).toEqual(['认输'])
  })

  it('falls back to e1 / settings Markdown when the card is absent or empty', () => {
    const e1 = [
      '# 主角设定',
      '主角：林澜',
      '- 林澜的口头禅是“来都来了”',
      '- 林澜说话短促，爱用账本打比方',
      '- 林澜禁语：当众示弱、哭穷',
      '- 林澜自称“我”',
      '- 林澜称呼主角“东家”',
      '- 韩铁衣的习惯动作：按刀',
      '- 韩铁衣说话慢，喜欢绕圈',
      '- 韩铁衣称呼主角“小子”',
      '- 口头禅（苏清鸢）：账本、亏空',
    ].join('\n')
    for (const sheet of [undefined, null, { core: [], voice: [] }]) {
      const profiles = extractVoiceProfiles([e1], sheet)
      expect(profiles.map(item => [item.name, item.source])).toEqual([['林澜', 'settings'], ['韩铁衣', 'settings'], ['苏清鸢', 'settings']])
      expect(profiles[0]).toMatchObject({
        syntax: '短促，爱用账本打比方', lexicon: ['来都来了'], addressForProtagonist: '东家', selfReference: '我',
      })
      expect(profiles[0]?.forbidden).toEqual(['当众示弱', '哭穷'])
      expect(profiles[1]).toMatchObject({ syntax: '慢，喜欢绕圈', addressForProtagonist: '小子', mannerism: '按刀' })
      expect(profiles[2]?.lexicon).toEqual(['账本', '亏空'])
    }
    expect(splitVoiceRules('禁语：“当众示弱”/哭穷；认输')).toEqual(['当众示弱', '哭穷', '认输'])
    expect(extractVoiceProfiles([])).toEqual([])
    expect(extractVoiceProfiles(['| 角色 | 句式 |\n| --- | --- |\n| 林澜 | 短句 |'])).toEqual([])
  })
})

describe('voice enforcement', () => {
  const profiles: readonly VoiceProfile[] = [
    profile({ name: '林澜', forbidden: ['当众示弱', '哭穷'] }),
    profile({ name: '韩铁衣', forbidden: ['认输'] }),
  ]

  it('flags a forbidden phrase only inside the attributed character\'s dialogue', () => {
    const text = [
      '林澜推门进来。',
      '韩铁衣冷笑：“认输？本官从不认输。”',
      '林澜看了他一眼：“当众示弱？我从不哭穷。”',
      '韩铁衣沉声道：“当众示弱这种事，我不干。”',
      '旁白写道，林澜从不当众示弱，也从不哭穷。',
      '“当众示弱。”一个路人说。',
    ].join('\n\n')
    const violations = checkVoiceViolations(text, profiles)
    expect(violations.map(item => [item.kind, item.character, item.phrase])).toEqual([
      ['forbidden', '韩铁衣', '认输'],
      ['forbidden', '林澜', '当众示弱'],
      ['forbidden', '林澜', '哭穷'],
    ])
    for (const violation of violations) {
      expect(violation.check).toBe(VOICE_CHECK)
      expect(violation.excerpt).toContain(violation.phrase)
    }
    // Narration, another character's line, and an unattributed quote never count for 林澜.
    expect(violations.some(item => item.character === '林澜' && item.excerpt.includes('这种事'))).toBe(false)
  })

  it('detects self-reference and address drift against the declared forms', () => {
    const cast: readonly VoiceProfile[] = [
      profile({ name: '苏清鸢', addressForProtagonist: '前辈', selfReference: '属下' }),
      profile({ name: '林澜', addressForProtagonist: '东家', selfReference: '我' }),
    ]
    const clean = '苏清鸢低头：“前辈，属下这就去办。”'
    expect(checkVoiceViolations(clean, cast, { protagonistName: '林澜' })).toEqual([])
    const drift = [
      '苏清鸢低声道：“我这就去办。”',
      '苏清鸢点头：“林澜，此事我来。”',
    ].join('\n\n')
    const violations = checkVoiceViolations(drift, cast, { protagonistName: '林澜' })
    expect(violations.map(item => [item.kind, item.character, item.phrase, item.expected])).toEqual([
      ['self-reference', '苏清鸢', '我', '属下'],
      ['address', '苏清鸢', '林澜', '前辈'],
    ])
    // Without a protagonist name, borrowing another character's address form is still drift.
    const borrowed = checkVoiceViolations('苏清鸢笑道：“东家，属下明白。”', cast)
    expect(borrowed.map(item => [item.kind, item.phrase, item.expected])).toEqual([['address', '东家', '前辈']])
  })
})

describe('cognition ledger', () => {
  const settings = [
    '# 人物与关系',
    '主角：林澜',
    '- 不知（韩铁衣）：林澜的系统是残本',
    '- 知情（林澜）：系统会反噬',
    '- 知情（林澜）：港口账本被改过',
    '- 秘密（苏清鸢）：港口账本被改过',
    '- 秘密（苏清鸢）：林澜是内应',
    '- 误读（韩铁衣）：林澜只是普通账房',
    '韩铁衣一直以为林澜贪财。',
  ].join('\n')
  const snapshot = JSON.stringify({
    version: 1,
    inputRefs: [{ artifactId: 'artifact_00000000-0000-4000-8000-000000000001' }],
    chapterNumber: 1,
    characterStatus: [{ name: '林澜', status: '已确认系统会反噬' }],
    unrecoveredForeshadowing: [{ note: '韩铁衣一直不知道林澜是内应' }],
    usedPlotBridges: [{ note: '林澜查明了航标。' }],
  })

  function ledgerOf(pov: string | null = '林澜'): CognitionLedger {
    return buildCognitionLedger({
      settingsTexts: [settings], snapshots: [snapshot], characters: ['林澜', '韩铁衣', '苏清鸢'], povCharacter: pov,
    })
  }

  it('tracks knows, unknowns, secrets and misreads from settings and continuity snapshots', () => {
    const ledger = ledgerOf()
    expect(ledger.povCharacter).toBe('林澜')
    expect(ledger.boundaries.find(item => item.name === '林澜')?.knows).toEqual(['系统会反噬', '港口账本被改过'])
    const han = ledger.boundaries.find(item => item.name === '韩铁衣')
    expect(han?.unknowns).toEqual(['林澜的系统是残本', '林澜是内应'])
    expect(han?.misreads).toEqual(['林澜只是普通账房', '林澜贪财'])
    expect(ledger.boundaries.find(item => item.name === '苏清鸢')?.secrets).toEqual(['港口账本被改过', '林澜是内应'])
    expect(ledger.secrets).toEqual([
      { fact: '林澜的系统是残本', hiddenFrom: ['韩铁衣'], holders: [] },
      { fact: '港口账本被改过', hiddenFrom: ['苏清鸢'], holders: ['林澜'] },
      { fact: '林澜是内应', hiddenFrom: ['苏清鸢', '韩铁衣'], holders: [] },
    ])
    expect(ledgerOf()).toEqual(ledger)
  })

  it('flags a non-viewpoint character stating a fact unknown to them and a narrator explaining the irony', () => {
    const ledger = ledgerOf()
    const body = [
      '林澜站在门口。',
      '韩铁衣冷笑：“林澜的系统是残本，你早就知道了吧？”',
      '苏清鸢柔声道：“港口账本被改过，我查过了。”',
      '林澜低声道：“林澜是内应。”',
      '其实他们误会了，韩铁衣并不知道真相。',
      '众人不知他其实早已看穿。',
      '他们知道真相。',
    ].join('\n\n')
    const leaks = checkCognitionLeaks(body, ledger, '林澜')
    expect(leaks.map(item => [item.kind, item.character, item.fact])).toEqual([
      ['secret', '韩铁衣', '林澜的系统是残本'],
      ['secret', '苏清鸢', '港口账本被改过'],
      ['narrator-irony', null, '其实他们误会了'],
      ['narrator-irony', null, '众人不知他其实'],
    ])
    for (const leak of leaks) {
      expect(leak.check).toBe(COGNITION_CHECK)
      expect(leak.excerpt).toContain(leak.fact)
    }
    expect(leaks.every(leak => leak.kind === 'narrator-irony' || leak.character !== '林澜')).toBe(true)
  })

  it('never reports narrator irony without a named viewpoint, or for a phrase inside dialogue', () => {
    const noPov = ledgerOf(null)
    expect(checkCognitionLeaks('其实他们误会了。', noPov, null)).toEqual([])
    const ledger = ledgerOf()
    expect(checkCognitionLeaks('“其实他们误会了。”韩铁衣说。', ledger, '林澜').filter(leak => leak.kind === 'narrator-irony')).toEqual([])
    expect(checkCognitionLeaks('韩铁衣知道林澜是内应。', ledger, '林澜').filter(leak => leak.kind === 'secret')).toEqual([])
  })

  it('caps findings so one advisory paragraph stays bounded', () => {
    const duplicates = Array.from({ length: MAX_VOICE_FINDINGS + 4 }, (_, index) => `林澜喝道：“当众示弱${index}！”`).join('\n\n')
    const voice = checkVoiceViolations(duplicates, [profile({ name: '林澜', forbidden: ['当众示弱'] })])
    expect(voice).toHaveLength(1)
    const many = new Set(voice.map(item => item.phrase))
    expect(many.size).toBe(voice.length)
    const leaks = checkCognitionLeaks(`${'其实他们误会了。'.repeat(MAX_COGNITION_FINDINGS + 4)}`, ledgerOf(), '林澜')
    expect(leaks).toHaveLength(1)
  })
})

describe('compact briefs', () => {
  it('bounds the voice brief and keeps only characters in the chapter', () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      name: `角色${String(index + 1).padStart(2, '0')}`,
      lexicon: '账本、亏空、旧码头、航标、灯塔、潮汐',
      forbidden: '当众示弱、哭穷、认输、求饶',
    }))
    const profiles = extractVoiceProfiles([], parseCharacterSheet(card(rows)))
    const brief = formatVoiceBrief(profiles)
    expect(brief.length).toBeGreaterThan(0)
    expect(countHanChars(brief)).toBeLessThanOrEqual(VOICE_BRIEF_MAX_HAN)
    expect(VOICE_BRIEF_MAX_HAN).toBe(600)
    const cast = formatVoiceBrief(profiles, { cast: ['角色03', '角色07'] })
    expect(countHanChars(cast)).toBeLessThanOrEqual(VOICE_BRIEF_MAX_HAN)
    expect(cast).toContain('角色03')
    expect(cast).toContain('角色07')
    expect(cast).not.toContain('角色01')
    const appearing = formatVoiceBrief(profiles, { chapterText: '角色05推门进来。' })
    expect(appearing).toContain('角色05')
    expect(appearing).not.toContain('角色06')
    expect(formatVoiceBrief([])).toBe('')
  })

  it('bounds the cognition brief and follows the cast order', () => {
    const names = ['苏清鸢', '沈丹青', '韩铁衣', '白露', '周砚', '小陶', '老陈', '青禾', '阿七', '知微']
    const lines = ['主角：林澜']
    for (const name of names) {
      lines.push(`- 不知（${name}）：林澜的真实身份是旧港的守灯人后代`)
      lines.push(`- 误读（${name}）：林澜只是一个贪财的账房先生`)
      lines.push(`- 秘密（${name}）：港口账本被改过三页`)
      lines.push(`- 知情（${name}）：航标在退潮时会亮起`)
    }
    const ledger = buildCognitionLedger({ settingsTexts: [lines.join('\n')], characters: ['林澜', '苏清鸢', '韩铁衣'], povCharacter: '林澜' })
    const brief = formatCognitionBrief(ledger)
    expect(brief.length).toBeGreaterThan(0)
    expect(countHanChars(brief)).toBeLessThanOrEqual(COGNITION_BRIEF_MAX_HAN)
    expect(COGNITION_BRIEF_MAX_HAN).toBe(500)
    expect(brief).toContain('视角=林澜')
    const cast = formatCognitionBrief(ledger, { cast: ['韩铁衣', '苏清鸢'] })
    expect(cast.indexOf('韩铁衣')).toBeLessThan(cast.indexOf('苏清鸢'))
    expect(cast).not.toContain('白露')
    expect(formatCognitionBrief({ povCharacter: null, boundaries: [], secrets: [] })).toBe('')
  })

  it('adds the briefs to the version-19 prose brief only when they are non-empty', () => {
    const base = { chapterNumber: 1, sceneIds: ['s1'], obligations: [], minChapterWords: 3000, maxChapterWords: 5000, aimWords: 4000, inputs: [] }
    expect(buildBodyProsePrompt({ ...base, characterVoiceBrief: '', cognitionBrief: '' })).toBe(buildBodyProsePrompt(base))
    const prompt = buildBodyProsePrompt({
      ...base,
      characterVoiceBrief: '林澜｜禁 当众示弱',
      cognitionBrief: '【认知边界】视角=林澜\n韩铁衣｜不知 林澜是内应',
    })
    expect(prompt).toContain('## 人物声纹')
    expect(prompt).toContain('林澜｜禁 当众示弱')
    expect(prompt).toContain('## 认知边界')
    expect(prompt).toContain('韩铁衣｜不知 林澜是内应')
    expect(MAX_COGNITION_FINDINGS).toBe(12)
    expect(MAX_VOICE_FINDINGS).toBe(12)
  })

  it('appends findings that name the exact character, rule and excerpt to a repair instruction', () => {
    const voice = checkVoiceViolations('林澜喝道：“当众示弱？我从不哭穷。”', [profile({ name: '林澜', forbidden: ['当众示弱'] })])
    const leaks = checkCognitionLeaks('韩铁衣冷笑：“林澜是内应。”\n\n其实他们误会了。', buildCognitionLedger({
      settingsTexts: ['- 不知（韩铁衣）：林澜是内应'], characters: ['林澜', '韩铁衣'], povCharacter: '林澜',
    }), '林澜')
    expect(voice).toHaveLength(1)
    expect(leaks).toHaveLength(2)
    const instruction = appendVoiceCognitionFindings('Fix the body.', { voice, cognition: leaks })
    expect(instruction.startsWith('Fix the body.')).toBe(true)
    expect(instruction).toContain('林澜')
    expect(instruction).toContain('"当众示弱"')
    expect(instruction).toContain('韩铁衣')
    expect(instruction).toContain('其实他们误会了')
    expect(instruction).toContain('The narrator explains the misunderstanding')
    expect(instruction).toContain('not a gate')
    expect(appendVoiceCognitionFindings('Fix the body.', { voice: [], cognition: [] })).toBe('Fix the body.')
    expect(appendVoiceCognitionFindings('Fix the body.', undefined)).toBe('Fix the body.')
  })
})
