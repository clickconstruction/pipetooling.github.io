import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { parsePaperDef } from './definition'
import { paperLevelLine, startSettings, withBasis, withPaperOff, withTopic, type PaperDef } from './documentBuilder'
import { GC_CAN_WORDS, gcPickLines, gcPicksCountLine, gcPicksLevelLine, gcPicksRowFrom, gcPicksRowWords, picksSettingsFrom, sortGcPicks, unreadGcPicks, type GcPicksRow } from './gcPicks'
import { SECRECY_PAPER_FIXTURE } from './secrecyPaper.fixture'

const parsed = parsePaperDef(JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)))
if (!parsed.ok) throw new Error('the fixture is not a paper')
const DEF: PaperDef = parsed.def
const START = startSettings(DEF)
const ELEVATED = withBasis(DEF, START, 'gov')
const ONE_OFF = withTopic(DEF, ELEVATED, 'photos', 'strict')

/** A stored row. Every name is made up. */
const stored = (over: Record<string, unknown> = {}) => ({ id: 'p1', send_id: 's1', revision: 2, settings: ONE_OFF, sent_at: '2026-11-21T18:00:00Z', read_at: null, read_by_name: '', ...over })
const row = (over: Record<string, unknown> = {}, name = 'Northgate Sample Builders'): GcPicksRow => gcPicksRowFrom(stored(over), name) as GcPicksRow

describe('a GC’s picks out of the table', () => {
  it('reads a send of picks with who sent it', () => {
    expect(row()).toEqual({ id: 'p1', sendId: 's1', customerName: 'Northgate Sample Builders', revision: 2, settings: ONE_OFF, sentAt: '2026-11-21T18:00:00Z', readAt: null, readByName: '' })
    expect(row({ read_at: '2026-11-22T15:00:00Z', read_by_name: ' Dana Dev ' })).toMatchObject({ readAt: '2026-11-22T15:00:00Z', readByName: 'Dana Dev' })
  })

  it('never half reads one', () => {
    for (const bad of [null, 'row', [], stored({ id: 5 }), stored({ send_id: null }), stored({ revision: '2' }), stored({ sent_at: null }), stored({ settings: null }), stored({ settings: { off: false, basis: 'gov' } }), stored({ settings: { off: 'no', basis: 'gov', topics: {} } })]) {
      expect(gcPicksRowFrom(bad, 'A GC')).toBeNull()
    }
    // A stop that is not words is dropped from the picks, and its topic then reads as not picked.
    expect(picksSettingsFrom({ off: false, basis: 'gov', topics: { photos: 'strict', term: 4 } })).toEqual({ off: false, basis: 'gov', topics: { photos: 'strict' } })
  })

  it('lists the newest first, and counts the ones nobody opened', () => {
    const rows = [row({ id: 'old', sent_at: '2026-11-20T18:00:00Z', read_at: '2026-11-20T19:00:00Z' }), row({ id: 'new', sent_at: '2026-11-23T18:00:00Z' }), row({ id: 'mid', sent_at: '2026-11-21T18:00:00Z' })]
    expect(sortGcPicks(rows).map((r) => r.id)).toEqual(['new', 'mid', 'old'])
    expect(unreadGcPicks(rows)).toBe(2)
    expect(gcPicksCountLine(rows)).toBe('3 sends, 2 not read yet.')
    expect(gcPicksCountLine([row({ read_at: '2026-11-22T15:00:00Z' })])).toBe('1 send, all read.')
    expect(gcPicksCountLine([])).toBe('')
  })
})

describe('what the picks say', () => {
  it('says the level as the walk’s own chip does', () => {
    for (const s of [START, ELEVATED, ONE_OFF, withTopic(DEF, ONE_OFF, 'devices', 'off')]) expect(gcPicksLevelLine(DEF, s)).toBe(paperLevelLine(DEF, s))
    expect(gcPicksLevelLine(DEF, ONE_OFF)).toBe('Elevated, 1 page off it')
    expect(gcPicksLevelLine(DEF, withPaperOff(ONE_OFF))).toBe('Off')
  })

  it('says each topic in the builder’s order, with the ones off their basis marked', () => {
    const lines = gcPickLines(DEF, ONE_OFF)
    expect(lines.map((l) => l.key)).toEqual(DEF.topics.map((t) => t.key))
    expect(lines.find((l) => l.key === 'photos')).toEqual({ key: 'photos', label: DEF.topics.find((t) => t.key === 'photos')!.label, stop: 'Strict', offBasis: true, picked: true })
    expect(lines.filter((l) => l.offBasis).map((l) => l.key)).toEqual(['photos'])
    expect(lines.filter((l) => l.key !== 'photos').every((l) => l.stop === 'Elevated' && !l.offBasis)).toBe(true)
    expect(gcPickLines(DEF, withTopic(DEF, ELEVATED, 'devices', 'off')).find((l) => l.key === 'devices')?.stop).toBe('Off')
  })

  it('reads picks made on an older builder against the one published now', () => {
    const older = { off: false, basis: 'gov', topics: { photos: 'strict', a_topic_since_cut: 'gov', devices: 'a_level_since_cut' } }
    const lines = gcPickLines(DEF, older)
    expect(lines.map((l) => l.key)).toEqual(DEF.topics.map((t) => t.key))
    expect(lines.find((l) => l.key === 'devices')).toMatchObject({ stop: 'Not picked', offBasis: false, picked: false })
    expect(lines.find((l) => l.key === 'term')).toMatchObject({ stop: 'Not picked', picked: false })
    expect(gcPicksLevelLine(DEF, older)).toBe('Elevated, 1 page off it')
    expect(gcPicksLevelLine(DEF, { ...older, basis: 'a_level_since_cut' })).toBe('A level this builder no longer has, 1 page off it')
  })
})

describe('the words of one row', () => {
  it('says who, the day, the level, and that it is new', () => {
    expect(gcPicksRowWords(row(), DEF, 2)).toEqual({ who: 'Northgate Sample Builders', day: 'Nov 21', level: 'Elevated, 1 page off it', fresh: true, read: '', older: '' })
    expect(gcPicksRowWords(row({}, ''), DEF, 2).who).toBe('A GC')
  })

  it('says who read it and when', () => {
    expect(gcPicksRowWords(row({ read_at: '2026-11-22T15:00:00Z', read_by_name: 'Dana Dev' }), DEF, 2)).toMatchObject({ fresh: false, read: 'Read by Dana Dev on Nov 22.' })
    expect(gcPicksRowWords(row({ read_at: '2026-11-22T15:00:00Z' }), DEF, 2).read).toBe('Read on Nov 22.')
  })

  it('says when the builder moved on since they picked', () => {
    expect(gcPicksRowWords(row(), DEF, 3).older).toBe('Picked on revision 2. The builder is on revision 3 now.')
    expect(gcPicksRowWords(row(), DEF, 2).older).toBe('')
  })

  it('reads in plain words', () => {
    const w = gcPicksRowWords(row({ read_at: '2026-11-22T15:00:00Z', read_by_name: 'Dana Dev' }), DEF, 3)
    const words = [GC_CAN_WORDS.title, GC_CAN_WORDS.look.label, GC_CAN_WORDS.look.says, GC_CAN_WORDS.send.label, GC_CAN_WORDS.send.says, GC_CAN_WORDS.list, GC_CAN_WORDS.notSaved, GC_CAN_WORDS.notRead, w.read, w.older, gcPicksCountLine([row()])]
    expect(words.flatMap((t) => plainWordsFailures(t))).toEqual([])
  })
})
