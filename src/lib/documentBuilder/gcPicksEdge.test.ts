/**
 * The rules of a GC's send of picks, as the edge function holds them (punch list #404, step 10): what the page sent
 * is read, the picks are held to the builder as published, and an hour's sends are counted. The kernel is the
 * function's own file, run here. The paper is the placeholder fixture and every name is made up.
 */
import { describe, expect, it } from 'vitest'
import { BUILDER_PICKS_MAX_TOPICS, BUILDER_PICKS_PER_HOUR, BUILDER_PICKS_WORDS, builderPicksAsk, cleanBuilderPicks, picksInLastHour } from '../../../supabase/functions/_shared/documentBuilderPicks'
import { GC_PICKS_REFUSALS, gcPicksRefusal } from './customerPageBuilders'
import { parsePaperDef } from './definition'
import { startSettings, topicFloor, withBasis, withTopic, type PaperDef } from './documentBuilder'
import { SECRECY_PAPER_FIXTURE } from './secrecyPaper.fixture'

const PUBLISHED: unknown = JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE))
const parsed = parsePaperDef(PUBLISHED)
if (!parsed.ok) throw new Error('the fixture is not a paper')
const DEF: PaperDef = parsed.def
const SEND = '00000000-0000-4000-8000-00000000a001'
const LEVELS = DEF.levels.map((l) => l.id)

describe('what the page sent', () => {
  const body = (over: Record<string, unknown> = {}) => ({ sendId: SEND, revision: 2, settings: startSettings(DEF), noticeReadAt: '2026-11-28T15:04:05.000Z', ...over })

  it('reads a send of picks, with the tick as an instant', () => {
    expect(builderPicksAsk(body())).toEqual({ sendId: SEND, revision: 2, settings: startSettings(DEF), noticeReadAt: '2026-11-28T15:04:05.000Z' })
    expect(builderPicksAsk(body({ sendId: SEND.toUpperCase() }))?.sendId).toBe(SEND)
    expect(builderPicksAsk(body({ noticeReadAt: '2026-11-28T09:04:05-06:00' }))?.noticeReadAt).toBe('2026-11-28T15:04:05.000Z')
  })

  it('keeps a tick that is not an instant as no tick, for the function to refuse in words', () => {
    for (const noticeReadAt of [null, undefined, '', 'yesterday', 5, true]) expect(builderPicksAsk(body({ noticeReadAt }))?.noticeReadAt).toBeNull()
  })

  it('reads nothing that is not a send of picks', () => {
    for (const bad of [null, 'picks', [], {}, body({ sendId: 'not-a-uuid' }), body({ sendId: null }), body({ revision: 0 }), body({ revision: 1.5 }), body({ revision: '2' }), body({ settings: null }), body({ settings: [] }), body({ settings: 'standard' })]) {
      expect(builderPicksAsk(bad)).toBeNull()
    }
  })
})

describe('the picks held to the builder as published', () => {
  it('takes the picks a walk starts on, and every level as a basis', () => {
    expect(cleanBuilderPicks(PUBLISHED, startSettings(DEF))).toEqual({ ok: true, picks: startSettings(DEF) })
    for (const level of LEVELS) {
      const s = withBasis(DEF, startSettings(DEF), level)
      expect(cleanBuilderPicks(PUBLISHED, s)).toEqual({ ok: true, picks: s })
    }
  })

  it('takes every stop the walk itself can reach on every topic', () => {
    for (const topic of DEF.topics) {
      for (const stop of ['off', ...LEVELS]) {
        // The walk holds a topic in every paper at its floor, so what it sends is always one the function takes.
        const walked = withTopic(DEF, startSettings(DEF), topic.key, stop)
        expect(cleanBuilderPicks(PUBLISHED, walked)).toEqual({ ok: true, picks: walked })
      }
    }
  })

  it('refuses Off on a topic that is in every paper, which the walk never sends', () => {
    const fixed = DEF.topics.filter((t) => topicFloor(t) > 0)
    expect(fixed.length).toBeGreaterThan(0)
    for (const topic of fixed) {
      const s = startSettings(DEF)
      expect(cleanBuilderPicks(PUBLISHED, { ...s, topics: { ...s.topics, [topic.key]: 'off' } })).toEqual({ ok: false, error: BUILDER_PICKS_WORDS.bad })
    }
    const loose = DEF.topics.find((t) => topicFloor(t) === 0)
    expect(loose).toBeDefined()
    const s = startSettings(DEF)
    expect(cleanBuilderPicks(PUBLISHED, { ...s, topics: { ...s.topics, [loose!.key]: 'off' } }).ok).toBe(true)
  })

  it('refuses a paper that is off, in its own words', () => {
    expect(cleanBuilderPicks(PUBLISHED, { ...startSettings(DEF), off: true })).toEqual({ ok: false, error: BUILDER_PICKS_WORDS.off })
  })

  it('refuses a basis, a stop or a shape the builder does not have', () => {
    const s = startSettings(DEF)
    const first = DEF.topics[0]!.key
    const without = { ...s.topics }
    delete without[first]
    for (const bad of [
      { ...s, basis: 'off' },
      { ...s, basis: 'platinum' },
      { ...s, basis: 7 },
      { ...s, off: 'no' },
      { off: false, basis: s.basis },
      { ...s, topics: [] },
      { ...s, topics: without },
      { ...s, topics: { ...s.topics, [first]: 'platinum' } },
      { ...s, topics: { ...s.topics, [first]: 2 } },
      { ...s, topics: { ...s.topics, [first]: null } },
    ]) {
      expect(cleanBuilderPicks(PUBLISHED, bad)).toEqual({ ok: false, error: BUILDER_PICKS_WORDS.bad })
    }
  })

  it('drops a topic the builder does not have and keeps the builder’s own order', () => {
    const s = startSettings(DEF)
    const shuffled = Object.fromEntries([...Object.entries(s.topics)].reverse())
    const got = cleanBuilderPicks(PUBLISHED, { off: false, basis: s.basis, topics: { extra: 'elevated', __proto__: 'x', ...shuffled }, more: 'ignored' })
    expect(got).toEqual({ ok: true, picks: s })
    if (got.ok) expect(Object.keys(got.picks.topics)).toEqual(DEF.topics.map((t) => t.key))
  })

  it('refuses a builder that is not one, so nothing is written against it', () => {
    const s = startSettings(DEF)
    for (const published of [null, [], 'paper', {}, { levels: [], topics: [] }, { levels: LEVELS.map((id) => ({ id })), topics: [] }, { levels: [{ name: 'no id' }], topics: [{ key: 'a' }] }]) {
      expect(cleanBuilderPicks(published, s)).toEqual({ ok: false, error: BUILDER_PICKS_WORDS.bad })
    }
    const many = { levels: LEVELS.map((id) => ({ id })), topics: Array.from({ length: BUILDER_PICKS_MAX_TOPICS + 1 }, (_, i) => ({ key: `t${i}` })) }
    expect(cleanBuilderPicks(many, s)).toEqual({ ok: false, error: BUILDER_PICKS_WORDS.bad })
  })
})

describe('six an hour from one send', () => {
  const now = Date.parse('2026-11-28T18:00:00Z')
  it('counts the sends inside the hour and no other', () => {
    expect(picksInLastHour([], now)).toBe(0)
    expect(picksInLastHour(['2026-11-28T17:59:59Z', '2026-11-28T17:00:01Z', '2026-11-28T17:00:00Z', '2026-11-28T12:00:00Z', null, undefined, 'never'], now)).toBe(2)
    expect(BUILDER_PICKS_PER_HOUR).toBe(6)
  })
})

describe('the refusals a GC can act on', () => {
  it('are the function’s own words, held on the page by their code', () => {
    expect(GC_PICKS_REFUSALS).toEqual({ gone: BUILDER_PICKS_WORDS.gone, lookOnly: BUILDER_PICKS_WORDS.lookOnly, changed: BUILDER_PICKS_WORDS.changed, tooMany: BUILDER_PICKS_WORDS.tooMany })
  })
  it('answers nothing for a code the page does not hold, or for no code', () => {
    expect(gcPicksRefusal({ error: 'x', code: 'changed' })).toBe(BUILDER_PICKS_WORDS.changed)
    for (const body of [null, 'changed', {}, { code: 'toString' }, { code: 'tick' }, { code: 5 }, { error: BUILDER_PICKS_WORDS.changed }]) expect(gcPicksRefusal(body)).toBeNull()
  })
})
