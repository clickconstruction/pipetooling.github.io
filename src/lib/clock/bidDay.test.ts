import { describe, expect, it } from 'vitest'
import {
  BID_DAY_COLORS,
  BID_DAY_SAID_CHOICES,
  BID_DAY_SAID_START,
  bidDayEmptyWords,
  bidDayEntries,
  bidDayMarksFromKept,
  bidDaySaidFromKept,
  bidDaySaidLabel,
  bidDayHasListToKeep,
  bidDayKeepLabel,
  bidDayKeptCount,
  bidDayKeptWords,
  bidDayPressLabel,
  bidDayRowLine,
  bidDaySize,
  bidDayTabLabel,
  bidDayTabsLabel,
  buildBidDayList,
  readBidDay,
  type BidDayPayload,
  worksOnBids,
} from './bidDay'

// A made-up day, 2026-11-25 in the company's zone: clocked in at 7:00 (13:00 UTC), read at 15:00 (21:00 UTC).
const B412 = 'b412'
const B398 = 'b398'
const B420 = 'b420'
const B431 = 'b431'
const at = (hhmm: string) => `2026-11-25T${hhmm}:00+00:00`

const payload = (over: Partial<BidDayPayload> = {}): BidDayPayload => ({
  day: '2026-11-25',
  from: '2026-11-25T06:00:00+00:00',
  to: '2026-11-26T06:00:00+00:00',
  now: at('21:00'),
  changes: [],
  beats: [],
  kept: [],
  sessions: [{ in: at('13:00'), out: null }],
  bids: [],
  ...over,
})
const names = { nameOf: (id: string) => `B${id.slice(1)} · ZZ Test ${id}`, jobOf: (id: string) => (id === B398 ? 'J1007' : null) }
const none = new Map<string, 'kept' | 'off'>()

describe('bidDaySize', () => {
  it('is to the minute under ten minutes, and never under one', () => {
    expect(bidDaySize(5)).toBe('1 minute')
    expect(bidDaySize(60)).toBe('1 minute')
    expect(bidDaySize(120)).toBe('2 minutes')
    expect(bidDaySize(9 * 60)).toBe('9 minutes')
  })
  it('is to five minutes under an hour', () => {
    expect(bidDaySize(10 * 60)).toBe('10 minutes')
    expect(bidDaySize(28 * 60)).toBe('30 minutes')
    expect(bidDaySize(42 * 60)).toBe('40 minutes')
    expect(bidDaySize(57 * 60)).toBe('55 minutes')
  })
  it('is to the half hour from an hour up', () => {
    expect(bidDaySize(58 * 60)).toBe('1 hour')
    expect(bidDaySize(70 * 60)).toBe('1 hour')
    expect(bidDaySize(80 * 60)).toBe('1.5 hours')
    expect(bidDaySize(172 * 60)).toBe('3 hours')
  })
})

describe('tab words', () => {
  it('names the tabs the app knows and spells out one it does not', () => {
    expect(bidDayTabLabel('cover-letter')).toBe('Cover Letter')
    expect(bidDayTabLabel('submission-followup')).toBe('Followup')
    expect(bidDayTabLabel('permit_news')).toBe('Permit News')
    // Time in the takeoff tool comes in under a tab of its own (punch list #475).
    expect(bidDayTabLabel('counttooling')).toBe('CountTooling')
  })
  it('joins the first two', () => {
    expect(bidDayTabsLabel(['takeoffs', 'pricing', 'counts'])).toBe('Takeoffs and Pricing')
    expect(bidDayTabsLabel(['counts'])).toBe('Counts')
    expect(bidDayTabsLabel([])).toBe('')
  })
})

describe('readBidDay', () => {
  it('is null with no read', () => {
    expect(readBidDay(null)).toBeNull()
  })

  it('reads a bid the person changed as worked, sized from its beats, with the tab the time went to first', () => {
    const read = readBidDay(
      payload({
        changes: [{ bid_id: B412, at: at('14:00'), own: 3, app: 0, tables: ['bid_pricing_assignments'] }],
        beats: [
          { bid_id: B412, tab: 'takeoffs', at: at('14:00'), seconds: 300 },
          { bid_id: B412, tab: 'takeoffs', at: at('14:05'), seconds: 300 },
          { bid_id: B412, tab: 'pricing', at: at('14:10'), seconds: 240 },
        ],
      }),
    )
    expect(read?.bids).toHaveLength(1)
    const b = read?.bids[0]
    expect(b).toMatchObject({ bidId: B412, kind: 'worked', seconds: 840, changes: 3, tabs: ['takeoffs', 'pricing'] })
    expect(b?.runs).toEqual([[Date.parse(at('14:00')), Date.parse(at('14:15'))]])
  })

  it('sizes a run of changes with no beat: the whole of a middle bucket, half of an end, a minute for one alone', () => {
    const read = readBidDay(
      payload({
        changes: [
          { bid_id: B412, at: at('14:00'), own: 1, app: 0, tables: ['bids_count_rows'] },
          { bid_id: B412, at: at('14:05'), own: 9, app: 0, tables: ['bids_count_rows'] },
          { bid_id: B412, at: at('14:10'), own: 2, app: 0, tables: ['bids_count_rows'] },
          { bid_id: B420, at: at('16:00'), own: 1, app: 0, tables: ['bids'] },
        ],
      }),
    )
    expect(read?.bids.map((b) => [b.bidId, b.seconds, b.tabs])).toEqual([
      [B412, 150 + 300 + 150, ['counts']],
      [B420, 60, ['edit-bid']],
    ])
  })

  it('reads a bid in front with nothing of the person changed as opened, and drops one seen under a minute', () => {
    const read = readBidDay(
      payload({
        changes: [{ bid_id: B431, at: at('15:00'), own: 0, app: 4, tables: ['cost_estimate_labor_rows'] }],
        beats: [
          { bid_id: B431, tab: 'labor', at: at('15:00'), seconds: 290 },
          { bid_id: B398, tab: 'counts', at: at('15:30'), seconds: 40 },
        ],
      }),
    )
    expect(read?.bids.map((b) => [b.bidId, b.kind, b.seconds])).toEqual([[B431, 'opened', 290]])
  })

  it('shows nothing for a bid only the app wrote, with no beat', () => {
    const read = readBidDay(payload({ changes: [{ bid_id: B431, at: at('15:00'), own: 0, app: 4, tables: ['cost_estimate_labor_rows'] }] }))
    expect(read?.bids).toEqual([])
  })

  it('runs the strip from the first clock in to now while a session is open', () => {
    const read = readBidDay(payload({ beats: [{ bid_id: B412, tab: 'pricing', at: at('14:00'), seconds: 300 }] }))
    expect(read?.startMs).toBe(Date.parse(at('13:00')))
    expect(read?.endMs).toBe(Date.parse(at('21:00')))
  })

  it('ends the strip at the last clock out when no session is open, and starts at the first trace with no session', () => {
    const closed = readBidDay(payload({ sessions: [{ in: at('13:00'), out: at('19:30') }], beats: [{ bid_id: B412, tab: 'pricing', at: at('14:00'), seconds: 300 }] }))
    expect(closed?.endMs).toBe(Date.parse(at('19:30')))
    const noClock = readBidDay(payload({ sessions: [], beats: [{ bid_id: B412, tab: 'pricing', at: at('14:00'), seconds: 300 }] }))
    expect(noClock?.startMs).toBe(Date.parse(at('14:00')))
    expect(noClock?.endMs).toBe(Date.parse(at('14:05')))
  })

  it('starts the strip at the clock in when the first trace shares its five minutes (punch list #445)', () => {
    // Clocked in at :22, the first beat at :23. The beat's bucket opens at :20, which proves nothing about :20 to :22.
    const read = readBidDay(payload({ sessions: [{ in: at('13:22'), out: null }], beats: [{ bid_id: B412, tab: 'pricing', at: at('13:23'), seconds: 60 }] }))
    expect(read?.startMs).toBe(Date.parse(at('13:22')))
    // The block is cut to the strip, so it starts at the clock in too.
    const list = buildBidDayList(read, none, [], names)
    expect(list.strip.startMs).toBe(Date.parse(at('13:22')))
    expect(list.strip.segments[0]?.leftPct).toBe(0)
  })

  it('still starts the strip at a trace whose five minutes end before the first clock in', () => {
    // A beat at :18 sits in the bucket :15 to :20, which is over before the clock in at :22: the person began at the bid.
    const before = readBidDay(payload({ sessions: [{ in: at('13:22'), out: null }], beats: [{ bid_id: B412, tab: 'pricing', at: at('13:18'), seconds: 60 }] }))
    expect(before?.startMs).toBe(Date.parse(at('13:15')))
    // A bucket that ends on the clock in's own minute is before it as well.
    const edge = readBidDay(payload({ sessions: [{ in: at('13:20'), out: null }], beats: [{ bid_id: B412, tab: 'pricing', at: at('13:17'), seconds: 60 }] }))
    expect(edge?.startMs).toBe(Date.parse(at('13:15')))
  })

  it('ends a closed day at the last clock out when the last trace shares its five minutes', () => {
    // Clocked out at :32 with a beat at :31. The beat's bucket runs to :35, which proves nothing about :32 to :35.
    const closed = readBidDay(payload({ sessions: [{ in: at('13:00'), out: at('19:32') }], beats: [{ bid_id: B412, tab: 'pricing', at: at('19:31'), seconds: 60 }] }))
    expect(closed?.endMs).toBe(Date.parse(at('19:32')))
    // A trace in the five minutes after the clock out's own still moves the end: the person went on after it.
    const after = readBidDay(payload({ sessions: [{ in: at('13:00'), out: at('19:32') }], beats: [{ bid_id: B412, tab: 'pricing', at: at('19:36'), seconds: 60 }] }))
    expect(after?.endMs).toBe(Date.parse(at('19:40')))
  })

  it('orders the bids by when each first shows', () => {
    const read = readBidDay(
      payload({
        beats: [
          { bid_id: B398, tab: 'pricing', at: at('16:00'), seconds: 300 },
          { bid_id: B412, tab: 'pricing', at: at('14:00'), seconds: 300 },
        ],
      }),
    )
    expect(read?.bids.map((b) => b.bidId)).toEqual([B412, B398])
  })
})

describe('buildBidDayList', () => {
  const read = readBidDay(
    payload({
      changes: [
        { bid_id: B412, at: at('14:00'), own: 3, app: 0, tables: ['bid_pricing_assignments'] },
        { bid_id: B398, at: at('17:00'), own: 1, app: 0, tables: ['bids_submission_entries'] },
      ],
      beats: [
        { bid_id: B412, tab: 'pricing', at: at('14:00'), seconds: 300 },
        { bid_id: B431, tab: 'counts', at: at('18:00'), seconds: 300 },
      ],
    }),
  )

  it('puts a changed bid on the upper shelf, kept, and an opened one on the lower', () => {
    const list = buildBidDayList(read, none, [], names)
    expect(list.worked.map((r) => [r.bidId, r.kept, bidDayRowLine(r)])).toEqual([
      [B412, true, '5 minutes · Pricing'],
      [B398, true, '1 minute · Followup'],
    ])
    expect(list.opened.map((r) => [r.bidId, bidDayRowLine(r)])).toEqual([[B431, '5 minutes · Counts']])
    expect(list.keptCount).toBe(2)
    expect(list.empty).toBe(false)
    expect(list.worked[1]?.jobLabel).toBe('J1007')
  })

  it('gives each bid one colour, on its row and on its block, filled only while it is kept', () => {
    const list = buildBidDayList(read, new Map([[B412, 'off']]), [], names)
    expect(list.worked[0]).toMatchObject({ bidId: B412, kept: false, color: BID_DAY_COLORS[0] })
    const seg = (id: string) => list.strip.segments.find((s) => s.bidId === id)
    expect(seg(B412)).toMatchObject({ color: BID_DAY_COLORS[0], filled: false })
    expect(seg(B398)).toMatchObject({ color: BID_DAY_COLORS[1], filled: true })
    expect(seg(B431)).toMatchObject({ color: BID_DAY_COLORS[2], filled: false })
    expect(list.keptCount).toBe(1)
  })

  it('moves an opened bid up, with its own line, once the person ticks it', () => {
    const list = buildBidDayList(read, new Map([[B431, 'kept']]), [], names)
    expect(list.opened).toEqual([])
    expect(list.worked.map((r) => [r.bidId, bidDayRowLine(r)])).toContainEqual([B431, '5 minutes · Counts'])
    expect(list.strip.segments.find((s) => s.bidId === B431)?.filled).toBe(true)
  })

  it('lists a bid the person added that the app never saw, with no size and no block', () => {
    const list = buildBidDayList(read, none, [B420], names)
    const row = list.worked[list.worked.length - 1]
    expect(row).toMatchObject({ bidId: B420, kept: true, source: 'person', size: '', where: 'Added by you', color: null })
    expect(bidDayRowLine(row!)).toBe('Added by you')
    expect(list.strip.segments.some((s) => s.bidId === B420)).toBe(false)
    expect(list.keptCount).toBe(3)
  })

  it('places a block by its share of the day', () => {
    const list = buildBidDayList(read, none, [], names)
    const seg = list.strip.segments.find((s) => s.bidId === B412)
    // 14:00 to 14:05 of a strip that runs 13:00 to 21:00.
    expect(seg?.leftPct).toBeCloseTo(12.5, 5)
    expect(seg?.widthPct).toBeCloseTo((5 / 480) * 100, 5)
  })

  it('is empty on a day the app saw nothing, and not once a bid is added', () => {
    const blank = readBidDay(payload())
    expect(buildBidDayList(blank, none, [], names)).toMatchObject({ empty: true, keptCount: 0, worked: [], opened: [] })
    expect(buildBidDayList(blank, none, [B420], names)).toMatchObject({ empty: false, keptCount: 1 })
    expect(buildBidDayList(null, none, [], names).empty).toBe(true)
  })

  it('keeps what an earlier clock out of the day said, and a bid kept then that today no longer names', () => {
    const marks = bidDayMarksFromKept([
      { bid_id: B412, state: 'off', source: 'app' },
      { bid_id: B420, state: 'kept', source: 'person' },
    ])
    const list = buildBidDayList(read, marks, [], names)
    expect(list.worked.find((r) => r.bidId === B412)?.kept).toBe(false)
    expect(list.worked.find((r) => r.bidId === B420)).toMatchObject({ kept: true, source: 'person' })
  })
})

describe('what the press keeps', () => {
  const read = readBidDay(
    payload({
      changes: [{ bid_id: B398, at: at('17:00'), own: 2, app: 0, tables: ['bid_pricing_assignments'] }],
      beats: [
        { bid_id: B398, tab: 'pricing', at: at('17:00'), seconds: 300 },
        { bid_id: B431, tab: 'counts', at: at('18:00'), seconds: 300 },
      ],
    }),
  )
  const list = buildBidDayList(read, new Map([[B431, 'off']]), [B420], names)

  it('keeps every row of the upper shelf, kept or off, and leaves an opened bid alone', () => {
    const upper = [
      { bid_id: B398, state: 'kept', source: 'app', seen_seconds: 300, tabs: ['pricing'], changes: 2, seen: [[Date.parse(at('17:00')) / 1000, 300]], said_seconds: null },
      { bid_id: B420, state: 'kept', source: 'person', seen_seconds: null, tabs: [], changes: 0, seen: [], said_seconds: 900 },
    ]
    // B431 was only opened and nobody said anything of it: no row.
    expect(bidDayEntries(buildBidDayList(read, new Map(), [B420], names))).toEqual(upper)
    // The same bid taken off by the person: its off is kept after the upper shelf (finding 1018).
    expect(bidDayEntries(list)).toEqual([...upper, { bid_id: B431, state: 'off', source: 'app', seen_seconds: 300, tabs: ['counts'], changes: 0, seen: [[Date.parse(at('18:00')) / 1000, 300]], said_seconds: null }])
  })

  it('keeps the off of an opened bid that was kept earlier in the day, so it does not come back (finding 1018)', () => {
    // The day already holds B431 as kept, from an earlier Keep my list.
    const stored = bidDayMarksFromKept([{ bid_id: B431, state: 'kept', source: 'app', said_seconds: null }] as never)
    const before = buildBidDayList(read, stored, [], names)
    expect(before.worked.map((r) => [r.bidId, r.kept])).toEqual([[B398, true], [B431, true]])
    // Take off: it reads with the opened bids again, marked as taken off.
    const after = buildBidDayList(read, new Map(stored).set(B431, 'off'), [], names)
    expect(after.worked.map((r) => r.bidId)).toEqual([B398])
    expect(after.opened.map((r) => [r.bidId, r.kept, r.takenOff])).toEqual([[B431, false, true]])
    // The press sends its off, which replaces the kept row.
    expect(bidDayEntries(after).map((e) => [e.bid_id, e.state])).toEqual([[B398, 'kept'], [B431, 'off']])
    // Read again with the off stored: still among the opened, and Add puts it back on the list.
    const again = buildBidDayList(read, new Map([[B431, 'off']]), [], names)
    expect(again.opened.map((r) => r.bidId)).toEqual([B431])
    expect(bidDayEntries(buildBidDayList(read, new Map([[B431, 'kept']]), [], names)).map((e) => [e.bid_id, e.state])).toEqual([[B398, 'kept'], [B431, 'kept']])
    // A caller that hands the upper shelf alone gets what it always got.
    expect(bidDayEntries({ worked: after.worked }).map((e) => e.bid_id)).toEqual([B398])
  })

  it('keeps about how long the person said a bid they added took, and no said time on a bid the app saw (punch list #475)', () => {
    const said = new Map([[B420, 3600], [B398, 1800]])
    const kept = bidDayEntries(buildBidDayList(read, new Map(), [B420], names, said))
    expect(kept.map((k) => [k.bid_id, k.source, k.said_seconds])).toEqual([
      [B398, 'app', null],
      [B420, 'person', 3600],
    ])
  })

  it('keeps where in the day each bid was seen: each five minutes with its seconds, oldest first', () => {
    const day = readBidDay(
      payload({
        // Three changes in a row with no beat: the two ends are half of five minutes, the middle all of it.
        changes: [
          { bid_id: B412, at: at('15:10'), own: 1, app: 0, tables: ['bids_count_rows'] },
          { bid_id: B412, at: at('15:00'), own: 1, app: 0, tables: ['bids_count_rows'] },
          { bid_id: B412, at: at('15:05'), own: 2, app: 0, tables: ['bids_count_rows'] },
        ],
        beats: [
          { bid_id: B398, tab: 'pricing', at: at('14:00'), seconds: 45 },
          { bid_id: B398, tab: 'pricing', at: at('16:30'), seconds: 200 },
          { bid_id: B398, tab: 'labor', at: at('16:30'), seconds: 200 },
        ],
      }),
    )
    const sec = (hhmm: string) => Date.parse(at(hhmm)) / 1000
    expect(day?.bids.find((b) => b.bidId === B412)?.pieces).toEqual([
      [Date.parse(at('15:00')), 150],
      [Date.parse(at('15:05')), 300],
      [Date.parse(at('15:10')), 150],
    ])
    // B398 was only opened, so the person ticks it onto the list. Its second stretch is capped at five minutes.
    const kept = bidDayEntries(buildBidDayList(day, new Map([[B398, 'kept']]), [], names))
    expect(kept.find((e) => e.bid_id === B398)?.seen).toEqual([
      [sec('14:00'), 45],
      [sec('16:30'), 300],
    ])
    expect(kept.find((e) => e.bid_id === B412)?.seen.map(([, seconds]) => seconds)).toEqual([150, 300, 150])
    // What a row keeps adds up to the size it shows.
    for (const e of kept) expect(e.seen.reduce((sum, [, seconds]) => sum + seconds, 0)).toBe(e.seen_seconds)
  })
})

describe('About how long? (punch list #475)', () => {
  it('offers four lengths and starts a new row on the first', () => {
    expect(BID_DAY_SAID_CHOICES.map(bidDaySaidLabel)).toEqual(['15 min', '30 min', '1 hour', '2 hours'])
    expect(BID_DAY_SAID_START).toBe(BID_DAY_SAID_CHOICES[0])
  })

  it('reads a length that is none of the four in minutes or hours', () => {
    expect(bidDaySaidLabel(2700)).toBe('45 min')
    expect(bidDaySaidLabel(5400)).toBe('1.5 hours')
    expect(bidDaySaidLabel(20)).toBe('1 min')
  })

  it('reads back what an earlier clock out of the day said, for a bid added by hand alone', () => {
    const said = bidDaySaidFromKept([
      { bid_id: B420, state: 'kept', source: 'person', said_seconds: 1800 },
      { bid_id: B398, state: 'kept', source: 'app', said_seconds: 600 },
      { bid_id: B431, state: 'kept', source: 'person', said_seconds: null },
      { bid_id: B412, state: 'kept', source: 'person' },
    ])
    expect([...said]).toEqual([[B420, 1800]])
    expect(bidDaySaidFromKept(null).size).toBe(0)
  })

  it('draws a bid added by hand on what was said, on 15 minutes with nothing said, and a bid the app saw on none', () => {
    const read = readBidDay(payload({ beats: [{ bid_id: B398, tab: 'pricing', at: at('17:00'), seconds: 300 }], changes: [{ bid_id: B398, at: at('17:00'), own: 1, app: 0, tables: ['bid_pricing_assignments'] }] }))
    const list = buildBidDayList(read, new Map([[B431, 'kept']]), [B420], names, new Map([[B431, 7200]]))
    expect(list.worked.map((r) => [r.bidId, r.said])).toEqual([
      [B398, null],
      [B431, 7200],
      [B420, 900],
    ])
  })
})

describe('a list with every bid taken off can still be kept (finding 1023)', () => {
  const row = (bidId: string, kept: boolean, takenOff?: true) => ({ bidId, kept, ...(takenOff ? { takenOff } : {}) }) as never
  it('has a list to keep with a bid on the list, or with an opened bid the person took off', () => {
    expect(bidDayHasListToKeep({ worked: [row('a', true)], opened: [] })).toBe(true)
    expect(bidDayHasListToKeep({ worked: [row('a', false)], opened: [] })).toBe(true)
    expect(bidDayHasListToKeep({ worked: [], opened: [row('a', false, true)] })).toBe(true)
    // An opened bid nobody said anything of is not a list, and neither is an empty day.
    expect(bidDayHasListToKeep({ worked: [], opened: [row('a', false)] })).toBe(false)
    expect(bidDayHasListToKeep({ worked: [], opened: [] })).toBe(false)
  })

  it('says what the press keeps, an empty list included', () => {
    expect(bidDayKeepLabel('Keep my list', { worked: [row('a', true), row('b', true)], opened: [], keptCount: 2 })).toBe('Keep my list · 2 bids')
    expect(bidDayKeepLabel('Keep my list', { worked: [], opened: [row('a', false, true)], keptCount: 0 })).toBe('Keep my list · no bids')
    expect(bidDayKeepLabel('Keep my list', { worked: [row('a', false)], opened: [], keptCount: 0 })).toBe('Keep my list · no bids')
    // Nothing to keep: the verb alone, on a press that is dead.
    expect(bidDayKeepLabel('Keep my list', { worked: [], opened: [row('a', false)], keptCount: 0 })).toBe('Keep my list')
  })

  it('the toast says the count, or that no bid is on the list', () => {
    expect(bidDayKeptWords(2)).toBe('Your list for today is kept: 2 bids.')
    expect(bidDayKeptWords(1)).toBe('Your list for today is kept: 1 bid.')
    expect(bidDayKeptWords(0)).toBe('Your list for today is kept: no bid is on it.')
    // Finding 1027: a take-off is a row the save writes, and it is not a bid kept.
    const sent = [{ state: 'kept' as const }, { state: 'off' as const }, { state: 'off' as const }]
    expect(bidDayKeptCount(sent)).toBe(1)
    expect(bidDayKeptCount(sent.slice(1))).toBe(0)
    expect(bidDayKeptWords(bidDayKeptCount(sent.slice(1)))).toBe('Your list for today is kept: no bid is on it.')
    expect(bidDayKeptCount([])).toBe(0)
  })
})

describe('bidDayPressLabel', () => {
  it('says what the press keeps, and is the verb alone with no bid', () => {
    expect(bidDayPressLabel('Complete clock out', 4)).toBe('Complete clock out · 4 bids')
    expect(bidDayPressLabel('Complete clock out', 1)).toBe('Complete clock out · 1 bid')
    expect(bidDayPressLabel('Complete clock out', 0)).toBe('Complete clock out')
  })
})

describe('worksOnBids', () => {
  it('offers the day on My time to the roles that work on bids', () => {
    expect(worksOnBids('estimator')).toBe(true)
    expect(worksOnBids('assistant')).toBe(true)
    expect(worksOnBids('helper')).toBe(false)
    expect(worksOnBids(null)).toBe(false)
  })
})

describe('bidDayEmptyWords', () => {
  it('names a note only where there is one to type', () => {
    expect(bidDayEmptyWords({ opened: 2, board: 0, noteBelow: true })).toBe('Tick a bid below to add it, or say what you did.')
    expect(bidDayEmptyWords({ opened: 2, board: 0, noteBelow: false })).toBe('Tick a bid below to add it.')
    expect(bidDayEmptyWords({ opened: 0, board: 3, noteBelow: true })).toBe('Add the bids you worked on, or say what you did below.')
    expect(bidDayEmptyWords({ opened: 0, board: 3, noteBelow: false })).toBe('Add the bids you worked on from your board below.')
  })

  it('away from the clock out, offers no press that is not there: no opened bid and no board', () => {
    expect(bidDayEmptyWords({ opened: 0, board: 0, noteBelow: false })).toBe('A bid you change on the Bids page today shows here.')
    expect(bidDayEmptyWords({ opened: 0, board: 0, noteBelow: true })).toBe('Add the bids you worked on, or say what you did below.')
  })
})
