import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { BID_DAY_COLORS } from './bidDay'
import {
  bidDayDidWord,
  bidDayJobWords,
  bidDayLabelSize,
  bidDayMoreLabel,
  bidDaySeenFromDb,
  bidDaySeenWords,
  bidDayTypedNote,
  buildSessionBidLabels,
  sessionLengthWords,
  type BidDayKeptRow,
  type BidDaySaidStretch,
  type BidDaySessionSpan,
} from './bidDayLabels'

// A made-up day, 2026-11-25 in the company's zone (six hours behind UTC that day). Every bid and time is invented.
const at = (hhmm: string) => Date.parse(`2026-11-25T${hhmm}:00-06:00`)
const NAMES: Record<string, { number: string; name: string; jobLabel?: string | null }> = {
  b905: { number: 'BP905', name: 'ZZ Test Medical Office' },
  b897: { number: 'BP897', name: 'ZZ Test Office', jobLabel: 'J1007' },
  b880: { number: 'BP880', name: 'ZZ Test Warehouse' },
  b891: { number: 'BP891', name: 'ZZ Test School Wing' },
  b866: { number: 'BP866', name: 'ZZ Test Clinic' },
}
const nameOf = (id: string) => NAMES[id] ?? { number: 'B?', name: id }
const row = (bidId: string, over: Partial<BidDayKeptRow> = {}): BidDayKeptRow => ({
  bidId,
  state: 'kept',
  source: 'app',
  seenSeconds: 0,
  tabs: [],
  changes: 0,
  seen: [],
  ...over,
})
/** Whole five-minute stretches from a time on: stretches('10:30', 3) is 10:30, 10:35 and 10:40, all of each. */
const stretches = (from: string, count: number, seconds = 300): Array<[number, number]> =>
  Array.from({ length: count }, (_, i) => [at(from) + i * 300_000, seconds] as [number, number])

const day: BidDaySessionSpan[] = [{ id: 's1', inMs: at('10:26'), outMs: at('17:55') }]
const build = (rows: BidDayKeptRow[], sessions: BidDaySessionSpan[] = day, nowMs = at('18:00')) => buildSessionBidLabels({ rows, sessions, nowMs, nameOf })

describe('the words a label is made of', () => {
  it('says what was done from the tab the bid spent the most on', () => {
    expect(bidDayDidWord('changed', ['pricing', 'counts'])).toBe('priced')
    expect(bidDayDidWord('changed', ['counts'])).toBe('counted')
    expect(bidDayDidWord('opened', ['submission-followup'])).toBe('follow-up')
    // A bid worked in the takeoff tool alone says where it was seen (punch list #475).
    expect(bidDayDidWord('opened', ['counttooling'])).toBe('in CountTooling')
    expect(bidDayDidWord('opened', ['cover-letter'])).toBe('cover letter')
    expect(bidDayDidWord('changed', ['edit-bid'])).toBe('edited')
  })
  it('spells a tab it does not know from its own letters, and says the kind when there is no tab', () => {
    expect(bidDayDidWord('opened', ['plan_room'])).toBe('plan room')
    expect(bidDayDidWord('changed', [])).toBe('changed')
    expect(bidDayDidWord('opened', [''])).toBe('opened')
    expect(bidDayDidWord('added', ['pricing'])).toBe('added')
  })
  it('says no size under five minutes, and rounds to five from there', () => {
    expect(bidDayLabelSize(10)).toBe('')
    expect(bidDayLabelSize(60)).toBe('')
    expect(bidDayLabelSize(299)).toBe('')
    expect(bidDayLabelSize(300)).toBe('5 minutes')
    expect(bidDayLabelSize(7 * 60)).toBe('5 minutes')
    expect(bidDayLabelSize(8 * 60)).toBe('10 minutes')
    expect(bidDayLabelSize(55 * 60)).toBe('55 minutes')
    expect(bidDayLabelSize(58 * 60)).toBe('1 hour')
    expect(bidDayLabelSize(80 * 60)).toBe('1.5 hours')
  })
  it('says the time seen to the minute', () => {
    expect(bidDaySeenWords(0)).toBe('no time')
    expect(bidDaySeenWords(20)).toBe('under a minute')
    expect(bidDaySeenWords(60)).toBe('1 minute')
    expect(bidDaySeenWords(35 * 60)).toBe('35 minutes')
    expect(bidDaySeenWords(60 * 60)).toBe('1 hour')
    expect(bidDaySeenWords(80 * 60)).toBe('1 hour 20 minutes')
    expect(bidDaySeenWords(125 * 60)).toBe('2 hours 5 minutes')
  })
  it('says a session length as hours and minutes', () => {
    expect(sessionLengthWords(at('17:55') - at('10:26'))).toBe('7h 29m')
    expect(sessionLengthWords(45 * 60_000)).toBe('45m')
    expect(sessionLengthWords(2 * 3_600_000)).toBe('2h')
  })
  it('names the press that opens the rest with the real count', () => {
    expect(bidDayMoreLabel(9, false)).toBe('All 9 bids')
    expect(bidDayMoreLabel(9, true)).toBe('Fewer')
    expect(bidDayMoreLabel(3, false)).toBe('')
  })
  it('reads the stretches the table holds, seconds to ms, and leaves a bad pair out', () => {
    expect(bidDaySeenFromDb(null)).toBeNull()
    expect(bidDaySeenFromDb('x')).toBeNull()
    expect(bidDaySeenFromDb([])).toEqual([])
    expect(bidDaySeenFromDb([[1795600800, 300], [1795601100, 120], ['x', 5], [1795601400], [1795601700, 0], [1795602000, 900]])).toEqual([
      [1795600800000, 300],
      [1795601100000, 120],
      [1795602000000, 300],
    ])
  })
  it('says Bids in the place of the office job, and leaves a bid or a job in the field alone', () => {
    const office = 'job-office'
    expect(bidDayJobWords({ bids: 9, onBid: false, jobId: office, officeJobId: office })).toBe('Bids · 9')
    expect(bidDayJobWords({ bids: 2, onBid: false, jobId: null, officeJobId: office })).toBe('Bids · 2')
    expect(bidDayJobWords({ bids: 2, onBid: true, jobId: null, officeJobId: office })).toBeNull()
    expect(bidDayJobWords({ bids: 2, onBid: false, jobId: 'job-field', officeJobId: office })).toBeNull()
    // The office job could not be read: a job keeps its own words.
    expect(bidDayJobWords({ bids: 2, onBid: false, jobId: office, officeJobId: null })).toBeNull()
    expect(bidDayJobWords({ bids: 0, onBid: false, jobId: office, officeJobId: office })).toBeNull()
  })
})

describe('buildSessionBidLabels, one session', () => {
  const rows = [
    row('b880', { tabs: ['submission-followup'], seenSeconds: 120, seen: [[at('15:25'), 120]] }),
    row('b905', { tabs: ['pricing', 'counts'], changes: 45, seenSeconds: 3300, seen: [...stretches('10:40', 8), ...stretches('13:55', 3)] }),
    row('b897', { tabs: ['counts'], changes: 118, seenSeconds: 900, seen: stretches('12:00', 3) }),
    row('b866', { source: 'person', seenSeconds: null }),
    row('b891', { state: 'off', tabs: ['pricing'], changes: 2, seenSeconds: 600, seen: stretches('16:00', 2) }),
  ]
  const got = build(rows).get('s1')

  it('puts the changed bids first, then the opened, then the added, most time first', () => {
    expect(got?.labels.map((l) => [l.number, l.kind, l.did, l.size])).toEqual([
      ['BP905', 'changed', 'priced', '55 minutes'],
      ['BP897', 'changed', 'counted', '15 minutes'],
      ['BP880', 'opened', 'follow-up', ''],
      ['BP866', 'added', 'added', ''],
    ])
  })
  it('leaves out a bid the person took off the list, on the labels and on the bar', () => {
    expect(got?.labels.some((l) => l.bidId === 'b891')).toBe(false)
    expect(got?.bar?.blocks.some((b) => b.bidId === 'b891')).toBe(false)
  })
  it('carries the job a bid became', () => {
    expect(got?.labels.find((l) => l.bidId === 'b897')?.jobLabel).toBe('J1007')
    expect(got?.labels.find((l) => l.bidId === 'b905')?.jobLabel).toBeNull()
  })
  it('gives a bid one colour, by the order each first showed in the day, on its label and on its blocks', () => {
    const colorOf = (id: string) => got?.labels.find((l) => l.bidId === id)?.color
    expect(colorOf('b905')).toBe(BID_DAY_COLORS[0])
    expect(colorOf('b897')).toBe(BID_DAY_COLORS[1])
    expect(colorOf('b880')).toBe(BID_DAY_COLORS[2])
    expect(colorOf('b866')).toBe(BID_DAY_COLORS[3])
    for (const b of got?.bar?.blocks ?? []) expect(b.color).toBe(colorOf(b.bidId))
  })
  it('writes one sentence with its values marked', () => {
    expect(plainSentence(got?.sentence ?? '')).toBe('4 bids. 2 changed, 1 opened, 1 added. Seen in Bids for 1 hour 12 minutes of 7h 29m.')
    expect(sentenceParts(got?.sentence ?? '').filter((p) => typeof p !== 'string')).toEqual([
      { kind: 'bids', text: '4 bids' },
      { kind: 'changed', text: '2' },
      { kind: 'opened', text: '1' },
      { kind: 'added', text: '1' },
      { kind: 'seen', text: '1 hour 12 minutes' },
    ])
  })
  it("makes the sentence's time the sum of the bar's blocks", () => {
    const span = at('17:55') - at('10:26')
    const blockSeconds = (got?.bar?.blocks ?? []).reduce((sum, b) => sum + (b.widthPct / 100) * span, 0) / 1000
    expect(Math.round(blockSeconds)).toBe(72 * 60)
    expect(Math.round(got?.seenSeconds ?? 0)).toBe(72 * 60)
  })
  it('draws stretches that touch as one block, and marks a changed bid solid', () => {
    const b905 = (got?.bar?.blocks ?? []).filter((b) => b.bidId === 'b905')
    expect(b905).toHaveLength(2)
    expect(b905.every((b) => b.changed)).toBe(true)
    expect(b905[0]?.title).toBe('BP905 · ZZ Test Medical Office')
    const b880 = (got?.bar?.blocks ?? []).filter((b) => b.bidId === 'b880')
    expect(b880).toHaveLength(1)
    expect(b880[0]?.changed).toBe(false)
    // Two minutes seen is a block two minutes wide, not the whole five.
    expect(Math.round(((b880[0]?.widthPct ?? 0) / 100) * (at('17:55') - at('10:26')))).toBe(120_000)
  })
  it('puts the hours under the bar: the two ends and even hours between', () => {
    expect(got?.bar?.ticks.map((t) => t.label)).toEqual(['10:26', '12:00', '2:00', '4:00', '5:55'])
    expect(got?.bar?.ticks[0]?.pct).toBe(0)
    // An hour twenty minutes after the start would print on top of the start's own time.
    const close = buildSessionBidLabels({
      rows: [row('b905', { seenSeconds: 300, seen: [[at('13:00'), 300]] })],
      sessions: [{ id: 's1', inMs: at('12:40'), outMs: at('16:04') }],
      nowMs: at('17:00'),
      nameOf: (id) => NAMES[id] ?? { number: 'A bid', name: 'you cannot open' },
    }).get('s1')
    expect(close?.bar?.ticks.map((t) => t.label)).toEqual(['12:40', '2:00', '3:00', '4:04'])
    expect(got?.bar?.ticks[got.bar.ticks.length - 1]?.pct).toBe(100)
  })
  it('says what a pressed label says', () => {
    const detailOf = (id: string) => plainSentence(got?.labels.find((l) => l.bidId === id)?.detail ?? '')
    expect(detailOf('b905')).toBe('45 changes on Pricing and Counts. In front for about 55 minutes.')
    expect(detailOf('b880')).toBe('Opened on Followup. Nothing changed.')
    expect(detailOf('b866')).toBe('Added by hand at clock out. The app saw nothing of it.')
    expect(plainSentence(build([row('b905', { changes: 1, seen: [[at('11:00'), 60]] })]).get('s1')?.labels[0]?.detail ?? '')).toBe('1 change.')
  })
})

describe('buildSessionBidLabels, the honest edges', () => {
  it('never says more time than the session holds', () => {
    // Two bids each say the whole of the same five minutes. The stretch holds five minutes and no more.
    const got = build([row('b905', { changes: 1, seen: stretches('11:00', 1) }), row('b897', { changes: 1, seen: stretches('11:00', 1) })]).get('s1')
    expect(Math.round(got?.seenSeconds ?? 0)).toBe(300)
    expect(got?.labels.map((l) => Math.round(l.seconds))).toEqual([150, 150])
    const short = build([row('b905', { changes: 3, seen: stretches('09:00', 12) })], [{ id: 's1', inMs: at('09:10'), outMs: at('09:20') }]).get('s1')
    expect(Math.round(short?.seenSeconds ?? 0)).toBe(600)
    expect(plainSentence(short?.sentence ?? '')).toBe('1 bid. 1 changed. Seen in Bids for 10 minutes of 10m.')
  })
  it('starts a block at the clock in when the bid was seen in the same five minutes', () => {
    const got = build([row('b905', { changes: 1, seen: [[at('10:25'), 240]] })]).get('s1')
    expect(got?.bar?.blocks[0]?.leftPct).toBe(0)
    expect(Math.round(got?.seenSeconds ?? 0)).toBe(240)
  })
  it('says so when the app saw nothing', () => {
    const got = build([row('b866', { source: 'person', seenSeconds: null })]).get('s1')
    expect(plainSentence(got?.sentence ?? '')).toBe('1 bid. 1 added. The app saw none of it in Bids.')
    expect(got?.bar?.blocks).toEqual([])
  })
  it('draws labels and no bar for a day kept before the stretches were saved', () => {
    const got = build([
      row('b905', { tabs: ['pricing'], changes: 12, seenSeconds: 1500, seen: null }),
      row('b880', { tabs: ['submission-followup'], changes: 1, seenSeconds: 60, seen: null }),
    ]).get('s1')
    expect(got?.bar).toBeNull()
    expect(got?.labels.map((l) => [l.number, l.did, l.size])).toEqual([
      ['BP905', 'priced', '25 minutes'],
      ['BP880', 'follow-up', ''],
    ])
    expect(plainSentence(got?.sentence ?? '')).toBe('2 bids. 2 changed. Seen in Bids for about 26 minutes that day.')
  })
  it('reads an open session to now', () => {
    const got = build([row('b905', { changes: 2, seen: stretches('11:00', 2) })], [{ id: 's1', inMs: at('10:26'), outMs: null }], at('12:26')).get('s1')
    expect(plainSentence(got?.sentence ?? '')).toBe('1 bid. 1 changed. Seen in Bids for 10 minutes of 2h.')
    expect(got?.bar?.endMs).toBe(at('12:26'))
  })
  it('answers nothing for a day with no kept bid, or with no session', () => {
    expect(build([row('b905', { state: 'off', changes: 2, seen: stretches('11:00', 2) })]).size).toBe(0)
    expect(build([row('b905', { changes: 2, seen: stretches('11:00', 2) })], []).size).toBe(0)
  })
})

describe('buildSessionBidLabels, a day in two sessions', () => {
  const two: BidDaySessionSpan[] = [
    { id: 'pm', inMs: at('13:00'), outMs: at('17:00') },
    { id: 'am', inMs: at('08:00'), outMs: at('12:00') },
  ]
  const rows = [
    row('b905', { tabs: ['pricing'], changes: 9, seen: [...stretches('09:00', 4), ...stretches('14:00', 2)] }),
    row('b897', { tabs: ['counts'], changes: 4, seen: stretches('10:00', 3) }),
    row('b880', { tabs: ['submission-followup'], seen: [[at('15:00'), 90]] }),
    row('b891', { tabs: ['pricing'], changes: 1, seenSeconds: 200, seen: [[at('12:30'), 200]] }),
    row('b866', { source: 'person', seenSeconds: null }),
  ]
  const got = build(rows, two)

  it('shows on each session the bids seen inside its own hours, with the time seen there', () => {
    expect(got.get('am')?.labels.map((l) => [l.number, l.size])).toEqual([
      ['BP905', '20 minutes'],
      ['BP897', '15 minutes'],
    ])
    expect(got.get('pm')?.labels.map((l) => [l.number, l.kind, l.size])).toEqual([
      ['BP905', 'changed', '10 minutes'],
      ['BP891', 'changed', ''],
      ['BP880', 'opened', ''],
      ['BP866', 'added', ''],
    ])
  })
  it("puts a bid added by hand, and one seen outside every session, on the day's last session with no block", () => {
    expect(got.get('am')?.labels.some((l) => l.bidId === 'b866' || l.bidId === 'b891')).toBe(false)
    expect(got.get('pm')?.bar?.blocks.some((b) => b.bidId === 'b866' || b.bidId === 'b891')).toBe(false)
  })
  it('keeps a bid its colour across both sessions', () => {
    const colorIn = (s: string) => got.get(s)?.labels.find((l) => l.bidId === 'b905')?.color
    expect(colorIn('am')).toBe(colorIn('pm'))
  })
  it("sums each session by its own blocks", () => {
    expect(plainSentence(got.get('am')?.sentence ?? '')).toBe('2 bids. 2 changed. Seen in Bids for 35 minutes of 4h.')
    expect(plainSentence(got.get('pm')?.sentence ?? '')).toBe('4 bids. 2 changed, 1 opened, 1 added. Seen in Bids for 12 minutes of 4h.')
  })
  it('gives a session with no bid no entry', () => {
    const quiet = build([row('b905', { changes: 9, seen: stretches('09:00', 4) })], two)
    expect([...quiet.keys()]).toEqual(['am'])
  })
})

describe('bidDayTypedNote', () => {
  const names = ['BP905 · ZZ Test Medical Office', 'BP897 · ZZ Test Office', 'BP866 · ZZ Test Clinic']
  it('leaves out the lines the clock-out list wrote, and keeps what the person typed', () => {
    const note = 'BP905 · ZZ Test Medical Office: 55 minutes, Pricing and Counts\nBP897 · ZZ Test Office (J1007): 1 minute, Followup\nBP866 · ZZ Test Clinic\nWaiting on the supply house.\nBack on it tomorrow.'
    expect(bidDayTypedNote(note, names)).toBe('Waiting on the supply house.\nBack on it tomorrow.')
  })
  it('answers nothing when the note was the list alone', () => {
    expect(bidDayTypedNote('BP905 · ZZ Test Medical Office: 1.5 hours, Pricing\nBP897 · ZZ Test Office: 1 minute', names)).toBe('')
  })
  it('leaves out a line of the list whose bid was renamed since', () => {
    expect(bidDayTypedNote('BP905 · ZZ Test Old Name: 1 minute, Followup\nSite walk', names)).toBe('Site walk')
  })
  it('keeps a typed line that only starts with a bid', () => {
    const typed = 'BP905 · ZZ Test Medical Office: waiting on the quote'
    expect(bidDayTypedNote(typed, names)).toBe(typed)
    expect(bidDayTypedNote(`BP897 · ZZ Test Office: 1 minute, Followup\n${typed}`, names)).toBe(typed)
  })
  it('keeps a typed line that names a bid further down, and a note with no list', () => {
    expect(bidDayTypedNote('Site walk\nBP866 · ZZ Test Clinic', names)).toBe('Site walk\nBP866 · ZZ Test Clinic')
    expect(bidDayTypedNote('  Calls and plans on paper  ', names)).toBe('Calls and plans on paper')
    expect(bidDayTypedNote(null, names)).toBe('')
  })
})

describe('buildSessionBidLabels, the whole session spread over its bids (punch list #475)', () => {
  // A made-up 6 h 40 m on the office job. Three bids seen for 25, 50 and 45 minutes.
  const rows = [
    row('b905', { changes: 3, tabs: ['pricing'], seen: stretches('09:40', 5) }),
    row('b897', { changes: 1, tabs: ['counts'], seen: stretches('11:30', 10) }),
    row('b880', { tabs: ['cover-letter'], seen: stretches('14:00', 9) }),
  ]
  const office: BidDaySessionSpan[] = [{ id: 's1', inMs: at('08:30'), outMs: at('15:10'), spreads: true }]
  const spreadDay = (stops?: Map<string, number | 'last-touch'>) => buildSessionBidLabels({ rows, sessions: office, nowMs: at('18:00'), nameOf, stops }).get('s1')

  it('says how much was seen, and that the rest is likely time by which bid was opened next', () => {
    const s1 = spreadDay()
    expect(plainSentence(s1?.sentence ?? '')).toBe(
      '3 bids. 2 changed, 1 opened. Seen in Bids for 2 hours of 6h 40m. The other 4 hours 40 minutes is likely time. A quiet stretch goes to the bid opened next.',
    )
    expect(s1?.spread).toBe(true)
    expect(Math.round((s1?.likelySeconds ?? 0) / 60)).toBe(280)
    expect(s1?.noneSeconds).toBe(0)
  })

  it('says both times on a label, and the likely times add up to the session', () => {
    const times = Object.fromEntries((spreadDay()?.labels ?? []).map((l) => [l.number, plainSentence(l.times)]))
    expect(times).toEqual({
      BP905: 'seen 25 min · likely 1 h 35 m',
      BP897: 'seen 50 min · likely 2 h 15 m',
      BP880: 'seen 45 min · likely 2 h 50 m',
    })
    expect(95 + 135 + 170).toBe(6 * 60 + 40)
  })

  it('marks the two times as values, and keeps the seen time the measured one', () => {
    const label = spreadDay()?.labels.find((l) => l.number === 'BP905')
    expect(sentenceParts(label?.times ?? '')).toEqual(['seen ', { kind: 'seen', text: '25 min' }, ' · likely ', { kind: 'likely', text: '1 h 35 m' }])
    expect(label?.seconds).toBe(25 * 60)
    expect(label?.size).toBe('25 minutes')
  })

  it('draws the likely time as its own blocks, and leaves the seen blocks as they were', () => {
    const plain = buildSessionBidLabels({ rows, sessions: [{ id: 's1', inMs: at('08:30'), outMs: at('15:10') }], nowMs: at('18:00'), nameOf }).get('s1')
    const s1 = spreadDay()
    expect(s1?.bar?.blocks).toEqual(plain?.bar?.blocks)
    expect(s1?.bar?.likely.map((b) => b.bidId)).toEqual(['b905', 'b897', 'b880', 'b880'])
    const width = (list: Array<{ widthPct: number }> | undefined) => (list ?? []).reduce((sum, b) => sum + b.widthPct, 0)
    expect(width(s1?.bar?.blocks) + width(s1?.bar?.likely)).toBeCloseTo(100, 6)
    // A likely block takes its bid's colour.
    const colorOf = new Map((s1?.labels ?? []).map((l) => [l.bidId, l.color]))
    for (const b of s1?.bar?.likely ?? []) expect(b.color).toBe(colorOf.get(b.bidId))
  })

  it('says where the likely time comes from on a pressed label', () => {
    const label = spreadDay()?.labels.find((l) => l.number === 'BP905')
    expect(plainSentence(label?.detail ?? '')).toBe('3 changes on Pricing. In front for about 25 minutes. Likely 1 h 35 m in all. 1 h 10 m of that is quiet time.')
  })

  it('changes nothing on a session that is not spread', () => {
    const s1 = buildSessionBidLabels({ rows, sessions: [{ id: 's1', inMs: at('08:30'), outMs: at('15:10') }], nowMs: at('18:00'), nameOf }).get('s1')
    expect(plainSentence(s1?.sentence ?? '')).toBe('3 bids. 2 changed, 1 opened. Seen in Bids for 2 hours of 6h 40m.')
    expect(s1?.spread).toBe(false)
    expect(s1?.bar?.likely).toEqual([])
    expect(s1?.labels.every((l) => l.times === '' && l.likelySeconds === 0)).toBe(true)
  })

  it('leaves the time after a sent last bid on no bid, and says so', () => {
    // The last bid of the day went out at 14:45, the end of its last stretch.
    const s1 = spreadDay(new Map([['b880', at('14:45')]]))
    expect(plainSentence(s1?.sentence ?? '')).toBe(
      '3 bids. 2 changed, 1 opened. Seen in Bids for 2 hours of 6h 40m. The other 4 hours 15 minutes is likely time. A quiet stretch goes to the bid opened next. 25 minutes after a bid was sent goes to no bid.',
    )
    const sent = s1?.labels.find((l) => l.number === 'BP880')
    expect(plainSentence(sent?.times ?? '')).toBe('seen 45 min · likely 2 h 25 m')
    expect(plainSentence(sent?.detail ?? '')).toContain('It was sent, so no quiet time after that goes to it.')
  })

  it('draws a session the app saw no bid in, on a day that has bids, as likely time alone', () => {
    const two: BidDaySessionSpan[] = [
      { id: 'am', inMs: at('08:00'), outMs: at('09:00'), spreads: true },
      { id: 'pm', inMs: at('09:30'), outMs: at('15:10'), spreads: true },
    ]
    const out = buildSessionBidLabels({ rows, sessions: two, nowMs: at('18:00'), nameOf })
    const am = out.get('am')
    expect(am?.labels.map((l) => l.number)).toEqual(['BP905'])
    expect(plainSentence(am?.labels[0]?.times ?? '')).toBe('likely 1 h')
    expect(am?.bar?.blocks).toEqual([])
    expect(am?.bar?.likely.length).toBe(1)
    expect(plainSentence(am?.sentence ?? '')).toBe(
      '1 bid. 1 changed. The app saw none of it in Bids. Its 1 hour is likely time. A quiet stretch goes to the bid opened next.',
    )
  })

  it('leaves a session on a job in the field as it was, beside one that is spread', () => {
    const two: BidDaySessionSpan[] = [
      { id: 'office', inMs: at('08:30'), outMs: at('12:45'), spreads: true },
      { id: 'field', inMs: at('13:30'), outMs: at('15:10') },
    ]
    const out = buildSessionBidLabels({ rows, sessions: two, nowMs: at('18:00'), nameOf })
    expect(out.get('field')?.spread).toBe(false)
    expect(out.get('field')?.bar?.likely).toEqual([])
    expect(out.get('office')?.spread).toBe(true)
    // The office session's last quiet minutes go to the bid opened next, which was opened in the field session.
    expect(out.get('office')?.labels.map((l) => l.number).sort()).toEqual(['BP880', 'BP897', 'BP905'])
  })

  it('gives a bid added by hand no likely time', () => {
    const withAdded = [...rows, row('b866', { source: 'person', seen: null })]
    const s1 = buildSessionBidLabels({ rows: withAdded, sessions: office, nowMs: at('18:00'), nameOf }).get('s1')
    const added = s1?.labels.find((l) => l.number === 'BP866')
    expect(added?.kind).toBe('added')
    expect(added?.times).toBe('')
    expect(added?.likelySeconds).toBe(0)
  })
})

describe('buildSessionBidLabels, what the person said of a quiet stretch (punch list #475, pick 3)', () => {
  // The same made-up 6 h 40 m. The app's guess: 08:30 to 09:40 on BP905, 10:05 to 11:30 on BP897, the rest on BP880.
  const rows = [
    row('b905', { changes: 3, tabs: ['pricing'], seen: stretches('09:40', 5) }),
    row('b897', { changes: 1, tabs: ['counts'], seen: stretches('11:30', 10) }),
    row('b880', { tabs: ['cover-letter'], seen: stretches('14:00', 9) }),
  ]
  const office: BidDaySessionSpan[] = [{ id: 's1', inMs: at('08:30'), outMs: at('15:10'), spreads: true }]
  const say = (bidId: string | null, from: string, to: string): BidDaySaidStretch => ({ bidId, fromMs: at(from), toMs: at(to) })
  const saidDay = (said: BidDaySaidStretch[], kept: BidDayKeptRow[] = rows) => buildSessionBidLabels({ rows: kept, sessions: office, nowMs: at('18:00'), nameOf, said }).get('s1')
  // The person stayed on BP905 until 11:30, and took an hour away from the bids at 12:20.
  const corrected = () => saidDay([say('b905', '10:05', '11:30'), say(null, '12:20', '13:20')])

  it('says three times on a label, and the likely times with the time on no bid add up to the session', () => {
    const times = Object.fromEntries((corrected()?.labels ?? []).map((l) => [l.number, plainSentence(l.times)]))
    expect(times).toEqual({
      BP905: 'seen 25 min · said 1 h 25 m · likely 3 h',
      BP897: 'seen 50 min · likely 50 min',
      BP880: 'seen 45 min · likely 1 h 50 m',
    })
    expect(180 + 50 + 110 + 60).toBe(6 * 60 + 40)
    expect(sentenceParts(corrected()?.labels.find((l) => l.number === 'BP905')?.times ?? '')).toEqual([
      'seen ',
      { kind: 'seen', text: '25 min' },
      ' · said ',
      { kind: 'said', text: '1 h 25 m' },
      ' · likely ',
      { kind: 'likely', text: '3 h' },
    ])
  })

  it('says in the sentence how much was placed by hand and how much was marked as not on a bid', () => {
    const s1 = corrected()
    expect(plainSentence(s1?.sentence ?? '')).toBe(
      '3 bids. 2 changed, 1 opened. Seen in Bids for 2 hours of 6h 40m. The other 3 hours 40 minutes is likely time. A quiet stretch goes to the bid opened next. 1 hour 25 minutes of it was placed by hand. 1 hour was marked as not on a bid.',
    )
    expect(Math.round((s1?.saidSeconds ?? 0) / 60)).toBe(85)
    expect(Math.round((s1?.saidNoneSeconds ?? 0) / 60)).toBe(60)
  })

  it('lists each quiet stretch as a line, with who placed it', () => {
    expect((corrected()?.quiet ?? []).map((q) => `${q.when} · ${q.length} · ${q.where} · ${q.by}`)).toEqual([
      '8:30 AM to 9:40 AM · 1 h 10 m · BP905 · ZZ Test Medical Office · guess',
      '10:05 AM to 11:30 AM · 1 h 25 m · BP905 · ZZ Test Medical Office · said',
      '12:20 PM to 1:20 PM · 1 h · Not on a bid · said',
      '1:20 PM to 2:00 PM · 40 min · BP880 · ZZ Test Warehouse · guess',
      '2:45 PM to 3:10 PM · 25 min · BP880 · ZZ Test Warehouse · guess',
    ])
    const quiet = corrected()?.quiet ?? []
    expect(quiet[1]?.bidId).toBe('b905')
    expect(quiet[2]?.bidId).toBeNull()
    expect(quiet[2]?.color).toBeNull()
    expect([quiet[1]?.fromMs, quiet[1]?.toMs]).toEqual([at('10:05'), at('11:30')])
  })

  it('gives no line to a pause of under five minutes, or to a session that is not spread', () => {
    // BP905 seen four minutes of every five: each pause is a minute long.
    const paused = [row('b905', { changes: 1, seen: stretches('09:00', 6, 240) })]
    const s1 = buildSessionBidLabels({ rows: paused, sessions: [{ id: 's1', inMs: at('09:00'), outMs: at('09:30'), spreads: true }], nowMs: at('18:00'), nameOf }).get('s1')
    expect(s1?.quiet).toEqual([])
    const plain = buildSessionBidLabels({ rows, sessions: [{ id: 's1', inMs: at('08:30'), outMs: at('15:10') }], nowMs: at('18:00'), nameOf, said: [say(null, '12:20', '13:20')] }).get('s1')
    expect(plain?.quiet).toEqual([])
    expect(plain?.bar?.said).toEqual([])
  })

  it('draws the said time as its own bands, and the bar still adds up', () => {
    const s1 = corrected()
    expect(s1?.bar?.said.map((b) => [b.bidId, b.title])).toEqual([
      ['b905', 'BP905 · ZZ Test Medical Office · said'],
      ['', 'Not on a bid · said'],
    ])
    expect(s1?.bar?.said[1]?.color).toBe('')
    const width = (list: Array<{ widthPct: number }> | undefined) => (list ?? []).reduce((sum, b) => sum + b.widthPct, 0)
    expect(width(s1?.bar?.blocks) + width(s1?.bar?.likely) + width(s1?.bar?.said)).toBeCloseTo(100, 6)
    // The seen blocks are the ones a day with nothing said draws.
    expect(s1?.bar?.blocks).toEqual(saidDay([])?.bar?.blocks)
  })

  it('says on a pressed label how much of its quiet time was placed by hand', () => {
    const label = corrected()?.labels.find((l) => l.number === 'BP905')
    expect(plainSentence(label?.detail ?? '')).toBe(
      '3 changes on Pricing. In front for about 25 minutes. Likely 3 h in all. 2 h 35 m of that is quiet time. 1 h 25 m of the quiet time was placed by hand.',
    )
    expect(label?.saidSeconds).toBe(85 * 60)
  })

  it('gives a stretch to a bid added by hand, which the app never saw', () => {
    const withAdded = [...rows, row('b866', { source: 'person', seen: null })]
    const s1 = saidDay([say('b866', '12:20', '14:00')], withAdded)
    const added = s1?.labels.find((l) => l.number === 'BP866')
    expect(added?.kind).toBe('added')
    expect(plainSentence(added?.times ?? '')).toBe('said 1 h 40 m · likely 1 h 40 m')
    expect(plainSentence(s1?.labels.find((l) => l.number === 'BP880')?.times ?? '')).toBe('seen 45 min · likely 1 h 10 m')
  })

  it('reads nothing said for a bid that is off the day list: the stretch goes back to the guess', () => {
    const s1 = saidDay([say('b999', '10:05', '11:30')])
    expect(s1?.saidSeconds).toBe(0)
    expect(s1?.quiet.every((q) => q.by === 'guess')).toBe(true)
    expect(plainSentence(s1?.sentence ?? '')).toBe(plainSentence(saidDay([])?.sentence ?? ''))
  })

  it('reads a day with nothing said as it read before', () => {
    const before = buildSessionBidLabels({ rows, sessions: office, nowMs: at('18:00'), nameOf }).get('s1')
    const s1 = saidDay([])
    expect(s1?.sentence).toBe(before?.sentence)
    expect(s1?.labels.map((l) => l.times)).toEqual(before?.labels.map((l) => l.times))
    expect(s1?.bar?.said).toEqual([])
  })
})
