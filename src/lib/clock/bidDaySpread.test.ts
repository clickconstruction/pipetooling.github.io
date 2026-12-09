import { describe, expect, it } from 'vitest'
import { bidDayStops, minutesThatAddUp, spreadBidDay, spreadShortTime, type SessionSpread, type SpreadSession, type SpreadStop, type SpreadTouch } from './bidDaySpread'

// A made-up day, 2026-12-08 in the company's zone (six hours behind UTC that day). Every bid and time is invented.
const at = (hhmm: string) => Date.parse(`2026-12-08T${hhmm}:00-06:00`)
const touch = (bidId: string, from: string, to: string): SpreadTouch => ({ bidId, from: at(from), to: at(to) })
const office = (id: string, from: string, to: string, touches: SpreadTouch[] = []): SpreadSession => ({ id, inMs: at(from), endMs: at(to), spreads: true, touches })
const minutes = (ms: number) => Math.round(ms / 60_000)
/** A session's stretches as words: 'likely A 09:00-10:00'. */
const read = (s: SessionSpread | undefined) =>
  (s?.stretches ?? []).map((st) => {
    const hhmm = (ms: number) => new Date(ms - 6 * 3_600_000).toISOString().slice(11, 16)
    return `${st.kind} ${st.bidId ?? '-'} ${hhmm(st.from)}-${hhmm(st.to)}`
  })
const spread = (sessions: SpreadSession[], stops?: Record<string, SpreadStop>) => spreadBidDay({ sessions, stops: stops ? new Map(Object.entries(stops)) : undefined })

describe('spreadBidDay, the rule: a quiet stretch belongs to the bid opened next', () => {
  it('gives the time before the first touch to the first bid', () => {
    const out = spread([office('s1', '09:00', '10:05', [touch('A', '10:00', '10:05')])])
    expect(read(out.get('s1'))).toEqual(['likely A 09:00-10:00', 'seen A 10:00-10:05'])
  })

  it('gives the gap between two bids to the second, so a bid starts when the one before it was last touched', () => {
    const out = spread([office('s1', '10:00', '12:10', [touch('A', '10:00', '10:05'), touch('B', '12:00', '12:10')])])
    expect(read(out.get('s1'))).toEqual(['seen A 10:00-10:05', 'likely B 10:05-12:00', 'seen B 12:00-12:10'])
  })

  it("leaves a bid's own gaps its own", () => {
    const out = spread([office('s1', '10:00', '11:05', [touch('A', '10:00', '10:05'), touch('A', '11:00', '11:05')])])
    expect(read(out.get('s1'))).toEqual(['seen A 10:00-10:05', 'likely A 10:05-11:00', 'seen A 11:00-11:05'])
    expect(minutes(out.get('s1')?.byBid.get('A')?.likelyMs ?? 0)).toBe(55)
  })

  it("gives the time after the day's last touch to the last bid", () => {
    const out = spread([office('s1', '10:00', '15:00', [touch('A', '10:00', '10:05'), touch('B', '12:00', '12:10')])])
    expect(read(out.get('s1')).slice(-1)).toEqual(['likely B 12:10-15:00'])
  })

  it('goes back to a bid that is opened again: each quiet stretch is the next touch own', () => {
    const out = spread([office('s1', '09:00', '12:00', [touch('A', '09:30', '09:35'), touch('B', '10:00', '10:05'), touch('A', '11:00', '11:05')])])
    expect(read(out.get('s1'))).toEqual([
      'likely A 09:00-09:30',
      'seen A 09:30-09:35',
      'likely B 09:35-10:00',
      'seen B 10:00-10:05',
      'likely A 10:05-11:00',
      'seen A 11:00-11:05',
      'likely A 11:05-12:00',
    ])
  })

  it('adds up to the whole session, the seen and the likely apart', () => {
    // 6 h 40 m on the clock, three bids seen for 2 hours in all.
    const out = spread([
      office('s1', '08:30', '15:10', [touch('A', '09:40', '10:05'), touch('B', '11:30', '12:20'), touch('C', '14:00', '14:45')]),
    ])
    const s1 = out.get('s1')
    expect(minutes(s1?.seenMs ?? 0)).toBe(120)
    expect(minutes(s1?.likelyMs ?? 0)).toBe(280)
    expect(minutes(s1?.noneMs ?? 0)).toBe(0)
    expect(minutes((s1?.seenMs ?? 0) + (s1?.likelyMs ?? 0))).toBe(6 * 60 + 40)
    // A: 8:30 to 10:05. B: 10:05 to 12:20. C: 12:20 to the clock out.
    expect(minutes(s1?.byBid.get('A')?.likelyMs ?? 0)).toBe(70)
    expect(minutes(s1?.byBid.get('B')?.likelyMs ?? 0)).toBe(85)
    expect(minutes(s1?.byBid.get('C')?.likelyMs ?? 0)).toBe(100 + 25)
  })

  it('never puts a guess over a measurement: every touch comes back as seen, whole', () => {
    const touches = [touch('A', '09:40', '10:05'), touch('B', '10:05', '10:20'), touch('A', '13:00', '13:02')]
    const out = spread([office('s1', '09:00', '15:00', touches)])
    const seen = (out.get('s1')?.stretches ?? []).filter((st) => st.kind === 'seen')
    expect(seen.map((st) => [st.bidId, st.from, st.to])).toEqual(touches.map((t) => [t.bidId, t.from, t.to]))
  })

  it('gives one bid alone the whole session', () => {
    const out = spread([office('s1', '09:00', '15:00', [touch('A', '11:00', '11:10')])])
    expect(read(out.get('s1'))).toEqual(['likely A 09:00-11:00', 'seen A 11:00-11:10', 'likely A 11:10-15:00'])
    expect(minutes((out.get('s1')?.byBid.get('A')?.seenMs ?? 0) + (out.get('s1')?.byBid.get('A')?.likelyMs ?? 0))).toBe(360)
  })

  it('answers nothing for a day the app saw no bid on', () => {
    expect(spread([office('s1', '09:00', '15:00')]).size).toBe(0)
    expect(spread([]).size).toBe(0)
  })
})

describe('spreadBidDay, a day in two sessions', () => {
  it('spreads each session by itself, and never counts the break between them', () => {
    const out = spread([
      office('am', '08:00', '12:00', [touch('A', '09:00', '09:30')]),
      office('pm', '13:00', '17:00', [touch('B', '14:00', '14:20')]),
    ])
    // The morning's last stretch has a bid opened after it, in the afternoon: it is that bid's.
    expect(read(out.get('am'))).toEqual(['likely A 08:00-09:00', 'seen A 09:00-09:30', 'likely B 09:30-12:00'])
    expect(read(out.get('pm'))).toEqual(['likely B 13:00-14:00', 'seen B 14:00-14:20', 'likely B 14:20-17:00'])
    const whole = (id: string) => minutes((out.get(id)?.seenMs ?? 0) + (out.get(id)?.likelyMs ?? 0))
    expect(whole('am')).toBe(240)
    expect(whole('pm')).toBe(240)
  })

  it("gives a session with no touch to the bid opened after it, or to the day's last bid", () => {
    const before = spread([office('am', '08:00', '12:00'), office('pm', '13:00', '17:00', [touch('B', '14:00', '14:20')])])
    expect(read(before.get('am'))).toEqual(['likely B 08:00-12:00'])
    const after = spread([office('am', '08:00', '12:00', [touch('A', '09:00', '09:30')]), office('pm', '13:00', '17:00')])
    expect(read(after.get('pm'))).toEqual(['likely A 13:00-17:00'])
  })
})

describe('spreadBidDay, a session that is not on the office job', () => {
  it('leaves it alone, and still reads the bid touched in it as the bid opened next', () => {
    const field: SpreadSession = { id: 'field', inMs: at('13:00'), endMs: at('17:00'), spreads: false, touches: [touch('B', '15:00', '15:10')] }
    const out = spread([office('am', '08:00', '12:00', [touch('A', '09:00', '09:30')]), field])
    expect(out.has('field')).toBe(false)
    expect(read(out.get('am'))).toEqual(['likely A 08:00-09:00', 'seen A 09:00-09:30', 'likely B 09:30-12:00'])
  })

  it('answers nothing for a day with no session that is spread', () => {
    const field: SpreadSession = { id: 'field', inMs: at('13:00'), endMs: at('17:00'), spreads: false, touches: [touch('B', '15:00', '15:10')] }
    expect(spread([field]).size).toBe(0)
  })
})

describe('spreadBidDay, a bid that was sent stops earning', () => {
  const day = () => [office('s1', '09:00', '17:00', [touch('A', '10:00', '10:30'), touch('B', '13:00', '13:20'), touch('A', '15:00', '15:05')])]

  it('gives quiet time after the send to the next bid opened that is still earning', () => {
    // A was sent at 10:30. It is opened again at 15:00, for a follow-up, and the wait before that is not its own.
    const out = spread(
      [office('s1', '09:00', '17:00', [touch('A', '10:00', '10:30'), touch('A', '12:00', '12:05'), touch('B', '13:00', '13:20')])],
      { A: at('10:30') },
    )
    expect(read(out.get('s1'))).toEqual([
      'likely A 09:00-10:00',
      'seen A 10:00-10:30',
      'likely B 10:30-12:00',
      'seen A 12:00-12:05',
      'likely B 12:05-13:00',
      'seen B 13:00-13:20',
      'likely B 13:20-17:00',
    ])
  })

  it('leaves the time after a sent last bid on no bid', () => {
    const out = spread(day(), { A: at('15:05') })
    expect(read(out.get('s1')).slice(-2)).toEqual(['seen A 15:00-15:05', 'none - 15:05-17:00'])
    expect(minutes(out.get('s1')?.noneMs ?? 0)).toBe(115)
    // The session still adds up, with the time on no bid counted.
    const s1 = out.get('s1')
    expect(minutes((s1?.seenMs ?? 0) + (s1?.likelyMs ?? 0) + (s1?.noneMs ?? 0))).toBe(480)
  })

  it('splits a quiet stretch at the send when the send falls inside it', () => {
    const out = spread([office('s1', '09:00', '12:00', [touch('A', '11:00', '11:05'), touch('B', '11:30', '11:40')])], { A: at('10:00') })
    expect(read(out.get('s1')).slice(0, 2)).toEqual(['likely A 09:00-10:00', 'likely B 10:00-11:00'])
  })

  it('gives a bid sent before the day no quiet time at all, and keeps what was seen of it', () => {
    const out = spread(day(), { A: Number.NEGATIVE_INFINITY })
    expect(out.get('s1')?.byBid.get('A')).toEqual({ seenMs: 35 * 60_000, likelyMs: 0 })
    expect(read(out.get('s1'))).toEqual([
      'likely B 09:00-10:00',
      'seen A 10:00-10:30',
      'likely B 10:30-13:00',
      'seen B 13:00-13:20',
      // Only a sent bid is opened after 13:20, so that wait stays with the bid in hand before it.
      'likely B 13:20-15:00',
      'seen A 15:00-15:05',
      // The last bid touched was sent, so the last hours are on no bid.
      'none - 15:05-17:00',
    ])
  })

  it("stops a bid sent that day, at a time nobody kept, at its own last touch", () => {
    const out = spread(day(), { A: 'last-touch' })
    expect(read(out.get('s1'))).toEqual([
      'likely A 09:00-10:00',
      'seen A 10:00-10:30',
      'likely B 10:30-13:00',
      'seen B 13:00-13:20',
      'likely A 13:20-15:00',
      'seen A 15:00-15:05',
      'none - 15:05-17:00',
    ])
  })
})

describe('bidDayStops', () => {
  const sends = [
    { bidId: 'sentAtTen', sentOn: '2026-12-08', createdAt: '2026-12-08T17:00:00Z' },
    { bidId: 'sentAtTen', sentOn: '2026-12-08', createdAt: '2026-12-08T19:00:00Z' },
    { bidId: 'markedLater', sentOn: '2026-12-08', createdAt: '2026-12-10T17:00:00Z' },
  ]
  const stops = bidDayStops({
    workDate: '2026-12-08',
    bids: [
      { id: 'sentAtTen', sentOn: '2026-12-08' },
      { id: 'markedLater', sentOn: '2026-12-08' },
      { id: 'byHand', sentOn: '2026-12-08' },
      { id: 'sentBefore', sentOn: '2026-12-01' },
      { id: 'sentAfter', sentOn: '2026-12-09' },
      { id: 'notSent', sentOn: null },
    ],
    sends,
  })

  it('stops a bid sent on the day at the moment its first send was written', () => {
    expect(stops.get('sentAtTen')).toBe(Date.parse('2026-12-08T17:00:00Z'))
  })
  it('stops at the last touch when the send was written on another day, or the date was set by hand', () => {
    expect(stops.get('markedLater')).toBe('last-touch')
    expect(stops.get('byHand')).toBe('last-touch')
  })
  it('gives a bid sent before the day no quiet time, and leaves out one sent later or never', () => {
    expect(stops.get('sentBefore')).toBe(Number.NEGATIVE_INFINITY)
    expect(stops.has('sentAfter')).toBe(false)
    expect(stops.has('notSent')).toBe(false)
  })
  it('answers nothing for a day it cannot read', () => {
    expect(bidDayStops({ workDate: '', bids: [{ id: 'x', sentOn: '2026-12-01' }], sends: [] }).size).toBe(0)
  })
})

describe('the minutes a label says', () => {
  it('rounds the parts so that they add up to the whole', () => {
    // Three parts of 20.4 minutes are 61.2: each alone rounds to 20, and the whole to 61.
    const part = 20.4 * 60_000
    const out = minutesThatAddUp([part, part, part], 3 * part)
    expect(out.reduce((a, b) => a + b, 0)).toBe(61)
    expect(out).toEqual([21, 20, 20])
    expect(minutesThatAddUp([90_000, 30_000], 120_000)).toEqual([2, 0])
    expect(minutesThatAddUp([], 0)).toEqual([])
  })
  it('says a short time', () => {
    expect(spreadShortTime(25)).toBe('25 min')
    expect(spreadShortTime(60)).toBe('1 h')
    expect(spreadShortTime(142)).toBe('2 h 22 m')
    expect(spreadShortTime(0)).toBe('0 min')
  })
})
