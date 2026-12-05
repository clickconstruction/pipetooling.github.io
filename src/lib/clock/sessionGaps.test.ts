import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { GAP_MIN_MS, GAP_SHORT_WORDS, gapClockMinutes, gapLengthWords, gapLine, gapPlaces, sessionGaps, type GapSession } from './sessionGaps'

/** Central time in December is six hours behind UTC, so 18:00Z reads 12:00 PM. */
const at = (hhmm: string, day = '2026-12-01') => `${day}T${hhmm}:00Z`

function session(id: string, inAt: string, outAt: string | null, over: Partial<GapSession> = {}): GapSession {
  return { id, user_id: 'u1', work_date: '2026-12-01', clocked_in_at: inAt, clocked_out_at: outAt, ...over }
}

const morning = session('a', at('14:00'), at('18:00'))
const afternoon = session('b', at('18:30'), at('22:30'))

describe('sessionGaps', () => {
  it('answers the gap between two sessions of a day', () => {
    expect(sessionGaps([morning, afternoon])).toEqual([
      { earlierId: 'a', laterId: 'b', startMs: Date.parse(at('18:00')), endMs: Date.parse(at('18:30')) },
    ])
  })

  it('reads the day in clock order, whatever order the rows come in', () => {
    expect(sessionGaps([afternoon, morning]).map((g) => [g.earlierId, g.laterId])).toEqual([['a', 'b']])
  })

  it('answers none for a change of focus, which closes one session and opens the next in the same moment', () => {
    expect(sessionGaps([morning, session('b', at('18:00'), at('22:00'))])).toEqual([])
  })

  it('draws a gap of a minute and none shorter', () => {
    const out = Date.parse(at('18:00'))
    const back = (ms: number) => session('b', new Date(out + ms).toISOString(), null)
    expect(sessionGaps([morning, back(GAP_MIN_MS - 1)])).toEqual([])
    expect(sessionGaps([morning, back(GAP_MIN_MS)])).toHaveLength(1)
  })

  it('answers a gap before a session that is still open, and none after it', () => {
    const open = session('b', at('18:30'), null)
    expect(sessionGaps([morning, open])).toHaveLength(1)
    expect(sessionGaps([morning, open, session('c', at('20:00'), at('21:00'))])).toHaveLength(1)
  })

  it('measures from the latest clock out, so sessions that overlap leave no gap between them', () => {
    const long = session('a', at('14:00'), at('19:00'))
    const inside = session('b', at('15:00'), at('16:00'))
    const next = session('c', at('19:30'), at('22:00'))
    expect(sessionGaps([long, inside, next])).toEqual([
      { earlierId: 'a', laterId: 'c', startMs: Date.parse(at('19:00')), endMs: Date.parse(at('19:30')) },
    ])
  })

  it('keeps each person and each day apart', () => {
    const other = session('b', at('18:30'), at('22:30'), { user_id: 'u2' })
    const nextDay = session('c', at('14:00', '2026-12-02'), at('18:00', '2026-12-02'), { work_date: '2026-12-02' })
    expect(sessionGaps([morning, other, nextDay])).toEqual([])
  })

  it('leaves a quick add and a rejected session out of the day', () => {
    const quick = session('q', at('18:10'), at('18:20'), { quick_add_minutes: 10 })
    const rejected = session('r', at('18:05'), at('18:25'), { rejected_at: at('23:00') })
    expect(sessionGaps([morning, quick, rejected, afternoon]).map((g) => [g.earlierId, g.laterId])).toEqual([['a', 'b']])
    expect(sessionGaps([morning, session('b', at('18:30'), at('22:30'), { rejected_at: at('23:00') })])).toEqual([])
  })

  it('answers every gap of a day with three sessions', () => {
    const evening = session('c', at('23:00'), null)
    expect(sessionGaps([morning, afternoon, evening]).map((g) => [g.earlierId, g.laterId])).toEqual([
      ['a', 'b'],
      ['b', 'c'],
    ])
  })
})

describe('gapLengthWords', () => {
  it('says minutes, hours, and both', () => {
    expect(gapLengthWords(30 * 60_000)).toBe('30 min')
    expect(gapLengthWords(60 * 60_000)).toBe('1 hr')
    expect(gapLengthWords(65 * 60_000)).toBe('1 hr 5 min')
    expect(gapLengthWords(125 * 60_000)).toBe('2 hr 5 min')
  })

  it('rounds to the minute and never says 0 min', () => {
    expect(gapLengthWords(29.6 * 60_000)).toBe('30 min')
    expect(gapLengthWords(61_000)).toBe('1 min')
    expect(gapLengthWords(20_000)).toBe('1 min')
  })
})

describe('gapLine', () => {
  it('writes the line of the card, in the company clock', () => {
    const [gap] = sessionGaps([morning, afternoon])
    expect(plainSentence(gapLine(gap!))).toBe('off the clock 12:00 PM to 12:30 PM · 30 min')
  })

  it('gives a gap of seconds no times, since both would read the same minute', () => {
    expect(gapLine({ startMs: 0, endMs: GAP_MIN_MS - 1 })).toBe(GAP_SHORT_WORDS)
    expect(plainSentence(gapLine({ startMs: Date.parse(at('18:00')), endMs: Date.parse(at('18:01')) }))).toBe('off the clock 12:00 PM to 12:01 PM · 1 min')
  })

  it('counts the length between the two times it writes, not from the seconds they drop (finding 893)', () => {
    const ms = (hhmmss: string) => Date.parse(`2026-12-01T${hhmmss}Z`)
    // 90 seconds across two minute edges: the times are two minutes apart, so the length is 2 min.
    const walked = { startMs: ms('05:33:57'), endMs: ms('05:35:27') }
    expect(gapClockMinutes(walked)).toBe(2)
    expect(plainSentence(gapLine(walked))).toBe('off the clock 11:33 PM to 11:35 PM · 2 min')
    // 30 minutes and 20 seconds across a minute's edge reads 12:00 PM to 12:31 PM, so 31 min.
    expect(plainSentence(gapLine({ startMs: ms('18:00:50'), endMs: ms('18:31:10') }))).toBe('off the clock 12:00 PM to 12:31 PM · 31 min')
    // 30 minutes and 40 seconds inside the same two minutes reads 12:00 PM to 12:30 PM, so 30 min.
    expect(plainSentence(gapLine({ startMs: ms('18:00:10'), endMs: ms('18:30:50') }))).toBe('off the clock 12:00 PM to 12:30 PM · 30 min')
    // Just under two minutes that crosses one edge reads two times a minute apart.
    expect(plainSentence(gapLine({ startMs: ms('18:00:00'), endMs: ms('18:01:59') }))).toBe('off the clock 12:00 PM to 12:01 PM · 1 min')
  })

  it('never writes two different times with a length under a minute: a gap that is drawn crosses an edge', () => {
    const startMs = Date.parse('2026-12-01T18:00:59Z')
    expect(gapClockMinutes({ startMs, endMs: startMs + GAP_MIN_MS })).toBe(1)
    expect(gapClockMinutes({ startMs: startMs - 59_000, endMs: startMs - 59_000 + GAP_MIN_MS })).toBe(1)
  })

  it('leads with the name it is given', () => {
    const [gap] = sessionGaps([morning, afternoon])
    expect(plainSentence(gapLine(gap!, ' ZZ Test Learner '))).toBe('ZZ Test Learner, off the clock 12:00 PM to 12:30 PM · 30 min')
    expect(gapLine({ startMs: 0, endMs: 1000 }, 'ZZ Test Learner')).toBe(`ZZ Test Learner, ${GAP_SHORT_WORDS}`)
  })

  it('never says break', () => {
    const [gap] = sessionGaps([morning, afternoon])
    expect(plainSentence(gapLine(gap!)).toLowerCase()).not.toContain('break')
  })
})

describe('gapPlaces', () => {
  it('puts the line below the later session in a list drawn newest first', () => {
    const places = gapPlaces([afternoon, morning])
    expect([...places.keys()]).toEqual(['b'])
    expect(places.get('b')?.side).toBe('below')
  })

  it('puts the line above the later session in a list drawn oldest first', () => {
    expect(gapPlaces([morning, afternoon]).get('b')?.side).toBe('above')
  })

  it('draws the line beside the later session when the earlier one sits in another list', () => {
    const places = gapPlaces([afternoon], [afternoon, morning])
    expect(places.get('b')?.side).toBe('below')
    expect(gapPlaces([morning], [afternoon, morning]).size).toBe(0)
  })

  it('keeps the line beside its own person in a list of several people, and says it is not between its two sessions', () => {
    const theirs = session('x', at('15:00'), at('21:00'), { user_id: 'u2' })
    const places = gapPlaces([afternoon, theirs, morning])
    expect([...places.keys()]).toEqual(['b'])
    expect(places.get('b')?.between).toBe(false)
  })

  it('says the line is between its two sessions when they are drawn next to each other, in either order', () => {
    expect(gapPlaces([afternoon, morning]).get('b')?.between).toBe(true)
    expect(gapPlaces([morning, afternoon]).get('b')?.between).toBe(true)
    expect(gapPlaces([afternoon], [afternoon, morning]).get('b')?.between).toBe(false)
  })
})
