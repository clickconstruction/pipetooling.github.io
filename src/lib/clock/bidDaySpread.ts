/**
 * A day's whole office time spread over its bids (punch list #475, the owner's ask of 2026-12-09). The app sees a
 * bid only while it is open on the Bids page, and a lot of bidding happens off it: plans, a supplier's site, a phone
 * call. So the time seen is a part of the day. This file sizes the rest. Pure.
 *
 * The rule, as the owner picked it. A quiet stretch belongs to the bid the person opens NEXT. So a bid's time starts
 * when the bid before it was last touched and ends at its own last touch, a bid's own gaps are its own, and the time
 * after the day's last touch goes to the last bid. The stretches of a session then add up to the whole session.
 *
 * What it never does.
 *   - A guess never overwrites a measurement: a stretch the app saw stays that bid's, as seen.
 *   - A bid that was sent stops earning: no quiet time after its send goes to it. That time goes on to the next bid
 *     opened that is still earning, then to the last bid touched before it, and failing both to no bid.
 *   - Only a session on the office job, or on no job, is spread. A session on a job in the field or clocked onto a
 *     bid keeps its hours where they are, though a bid touched in it still says which bid came next.
 *   - It feeds a look alone. Pay, approval and a bid's cost do not read it.
 *
 * What the person said. A person may say where a quiet stretch went: to a bid of the day, or to no bid. What they
 * said is laid over the quiet time before anything is guessed, so the day holds three kinds of time: seen, said and
 * guessed. A stretch the app saw stays seen, whatever was said over it. A stretch the person gave to a bid stays that
 * bid's though the bid was sent before it: the person was there, and the app was not.
 */

import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'

/** A stretch the app saw a bid in front, as the bar lays it. */
export type SpreadTouch = { bidId: string; from: number; to: number }

export type SpreadSession = {
  id: string
  inMs: number
  endMs: number
  /** Whether its quiet time is spread: the office job or no job, and not clocked onto a bid. */
  spreads: boolean
  /** The stretches seen inside it, in order, none over another. */
  touches: readonly SpreadTouch[]
}

/**
 * When a bid stops earning. A number is the moment it was sent. 'last-touch' is a bid sent that day at a time nobody
 * kept, which stops at the end of its own last touch. Leave a bid out when it was not sent by the end of the day.
 */
export type SpreadStop = number | 'last-touch'

/** Where the person said a stretch of the day went: to a bid, or to no bid when `bidId` is null. */
export type SpreadSaid = { from: number; to: number; bidId: string | null }

/**
 * 'seen' is measured. 'said' is quiet time the person placed, on a bid or on no bid. 'likely' is the guess. 'none' is
 * quiet time the guess gives to no bid.
 */
export type SpreadStretchKind = 'seen' | 'said' | 'likely' | 'none'
export type SpreadStretch = { kind: SpreadStretchKind; bidId: string | null; from: number; to: number }

export type SessionSpread = {
  sessionId: string
  /** The whole session, end to end, in order. */
  stretches: SpreadStretch[]
  /** Each bid's time in this session: seen, said by the person, and guessed. A bid with none is left out. */
  byBid: Map<string, { seenMs: number; saidMs: number; likelyMs: number }>
  seenMs: number
  /** Quiet time the person gave to a bid. */
  saidMs: number
  /** Quiet time the guess gave to a bid. */
  likelyMs: number
  /** Quiet time the guess gave to no bid. */
  noneMs: number
  /** Quiet time the person marked as on no bid. */
  saidNoneMs: number
}

const EPS = 1

/** What a rule for quiet time is asked: one quiet stretch, the day's touches in order, and when each bid stops earning. */
export type QuietTimeRuleInput = { from: number; to: number; touches: readonly SpreadTouch[]; stopOf: (bidId: string) => number }
/** A rule for quiet time: one quiet stretch in, its pieces out, in order and end to end, each `likely` or `none`. */
export type QuietTimeRule = (input: QuietTimeRuleInput) => SpreadStretch[]

/**
 * THE RULE of the day's window, whole and in one place: a quiet stretch goes to the bid opened NEXT. It is offered to
 * each bid touched at or after its end, in turn, each for as long as that bid still earns. What is left goes to the
 * last bid touched before it, which is how the time after the day's last touch reaches the last bid. What is still
 * left is on no bid.
 *
 * A bid's cost follows another rule, *the bid in hand keeps the clock* (`list_bid_hours`, the card's plan of
 * 2026-12-03), which gives a quiet stretch to the bid BEFORE it. The owner chose on 2026-12-09 to keep both: this one
 * for the window, that one for cost, until the corrections people make show which guesses better. To try another
 * rule in the window, write it as a `QuietTimeRule` and name it in `QUIET_TIME_RULE` below. Nothing else changes.
 */
export const quietGoesToTheBidOpenedNext: QuietTimeRule = ({ from, to, touches, stopOf }) => {
  const out: SpreadStretch[] = []
  let at = from
  const tried = new Set<string>()
  const offer = (bidId: string): void => {
    if (!(to - at > EPS) || tried.has(bidId)) return
    tried.add(bidId)
    const until = Math.min(to, stopOf(bidId))
    if (!(until - at > EPS)) return
    out.push({ kind: 'likely', bidId, from: at, to: until })
    at = until
  }
  for (const t of touches) {
    if (!(to - at > EPS)) break
    if (t.from >= to - EPS) offer(t.bidId)
  }
  if (to - at > EPS) {
    // Nobody opened next: the time after the last touch goes to the last bid.
    let before: SpreadTouch | null = null
    for (const t of touches) if (t.to <= from + EPS) before = t
    if (before) {
      tried.delete(before.bidId)
      offer(before.bidId)
    }
  }
  if (to - at > 0) out.push({ kind: 'none', bidId: null, from: at, to })
  return out
}

/** The rule the day's window follows. The one place to swap it. */
const QUIET_TIME_RULE: QuietTimeRule = quietGoesToTheBidOpenedNext

function push(list: SpreadStretch[], next: SpreadStretch): void {
  if (!(next.to - next.from > 0)) return
  const last = list[list.length - 1]
  if (last && last.kind === next.kind && last.bidId === next.bidId && Math.abs(last.to - next.from) < EPS) last.to = next.to
  else list.push({ ...next })
}

/**
 * The day's spread, a session at a time. A day the app saw no bid on answers nothing, and so does a session that is
 * not spread: each draws as it did before this file.
 */
export function spreadBidDay(input: {
  sessions: readonly SpreadSession[]
  stops?: ReadonlyMap<string, SpreadStop>
  /** What the person said of the day's quiet time. Where two overlap, the one that starts first holds its part. */
  said?: readonly SpreadSaid[]
}): Map<string, SessionSpread> {
  const out = new Map<string, SessionSpread>()
  const sessions = input.sessions.filter((s) => Number.isFinite(s.inMs) && s.endMs > s.inMs).sort((a, b) => a.inMs - b.inMs || a.id.localeCompare(b.id))
  // Every touch of the day in order, whatever session it fell in: a touch says which bid the person turned to.
  const touches = sessions
    .flatMap((s) => s.touches.filter((t) => t.bidId && t.to - t.from > 0))
    .sort((a, b) => a.from - b.from || a.to - b.to)
  if (touches.length === 0) return out

  const lastTouchEnd = new Map<string, number>()
  for (const t of touches) lastTouchEnd.set(t.bidId, Math.max(lastTouchEnd.get(t.bidId) ?? Number.NEGATIVE_INFINITY, t.to))
  const stopOf = (bidId: string): number => {
    const stop = input.stops?.get(bidId)
    if (stop == null) return Number.POSITIVE_INFINITY
    return stop === 'last-touch' ? (lastTouchEnd.get(bidId) ?? Number.NEGATIVE_INFINITY) : stop
  }

  /** One quiet stretch, given out by the window's rule. */
  const giveOut = (from: number, to: number, into: SpreadStretch[]): void => {
    for (const st of QUIET_TIME_RULE({ from, to, touches, stopOf })) push(into, st)
  }

  const said = (input.said ?? [])
    .filter((x) => Number.isFinite(x.from) && Number.isFinite(x.to) && x.to - x.from > 0)
    .sort((a, b) => a.from - b.from || a.to - b.to)

  /** One quiet stretch: what the person said of it first, and the guess for the rest. */
  const layQuiet = (from: number, to: number, into: SpreadStretch[]): void => {
    let at = from
    for (const x of said) {
      if (x.to <= at + EPS) continue
      if (x.from >= to - EPS) break
      const saidFrom = Math.max(x.from, at)
      const saidTo = Math.min(x.to, to)
      if (!(saidTo - saidFrom > EPS)) continue
      if (saidFrom - at > EPS) giveOut(at, saidFrom, into)
      push(into, { kind: 'said', bidId: x.bidId, from: saidFrom - at > EPS ? saidFrom : at, to: saidTo })
      at = saidTo
    }
    if (to - at > EPS) giveOut(at, to, into)
    else if (to - at > 0) {
      const last = into[into.length - 1]
      if (last) last.to = to
    }
  }

  for (const s of sessions) {
    if (!s.spreads) continue
    const stretches: SpreadStretch[] = []
    let at = s.inMs
    const mine = s.touches
      .map((t) => ({ bidId: t.bidId, from: Math.max(t.from, s.inMs), to: Math.min(t.to, s.endMs) }))
      .filter((t) => t.bidId && t.to - t.from > 0)
      .sort((a, b) => a.from - b.from)
    for (const t of mine) {
      const from = Math.max(t.from, at)
      if (from - at > EPS) layQuiet(at, from, stretches)
      if (t.to - from > 0) {
        push(stretches, { kind: 'seen', bidId: t.bidId, from, to: t.to })
        at = t.to
      }
    }
    if (s.endMs - at > EPS) layQuiet(at, s.endMs, stretches)

    const byBid = new Map<string, { seenMs: number; saidMs: number; likelyMs: number }>()
    let seenMs = 0
    let saidMs = 0
    let likelyMs = 0
    let noneMs = 0
    let saidNoneMs = 0
    for (const st of stretches) {
      const ms = st.to - st.from
      if (!st.bidId || st.kind === 'none') {
        if (st.kind === 'said') saidNoneMs += ms
        else noneMs += ms
        continue
      }
      const bid = byBid.get(st.bidId) ?? { seenMs: 0, saidMs: 0, likelyMs: 0 }
      if (st.kind === 'seen') {
        bid.seenMs += ms
        seenMs += ms
      } else if (st.kind === 'said') {
        bid.saidMs += ms
        saidMs += ms
      } else {
        bid.likelyMs += ms
        likelyMs += ms
      }
      byBid.set(st.bidId, bid)
    }
    out.set(s.id, { sessionId: s.id, stretches, byBid, seenMs, saidMs, likelyMs, noneMs, saidNoneMs })
  }
  return out
}

/**
 * Whole minutes that add up. Each part rounded by itself can leave the parts a minute off the whole, and a person
 * adds a day's bids up against the clock. So the whole is rounded first, and the minutes left over go to the parts
 * that lost the most. The answer is in the order given.
 */
export function minutesThatAddUp(partsMs: readonly number[], wholeMs: number): number[] {
  const whole = Math.max(0, Math.round(wholeMs / 60_000))
  const exact = partsMs.map((ms) => Math.max(0, ms) / 60_000)
  const floors = exact.map((m) => Math.floor(m + 1e-9))
  let left = whole - floors.reduce((sum, m) => sum + m, 0)
  const order = exact.map((m, i) => ({ i, lost: m - (floors[i] ?? 0) })).sort((a, b) => b.lost - a.lost || a.i - b.i)
  for (const o of order) {
    if (left <= 0) break
    floors[o.i] = (floors[o.i] ?? 0) + 1
    left -= 1
  }
  return floors
}

/** Whole minutes on a label, short: '25 min', '2 h', '2 h 22 m'. */
export function spreadShortTime(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  if (total < 60) return `${total} min`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m === 0 ? `${h} h` : `${h} h ${m} m`
}

/**
 * When each bid of a day stopped earning quiet time, from what the bid says of its send. A bid sent before the day
 * earns none of it. A bid sent on the day stops at the moment its send was written, when that moment is on the day,
 * and at its own last touch when no such moment is kept: a date set by hand, or a send written on a later day. A bid
 * not sent by the day's end is left out, and so is one whose send date cannot be read.
 */
export function bidDayStops(input: {
  workDate: string
  bids: ReadonlyArray<{ id: string; sentOn: string | null | undefined }>
  sends: ReadonlyArray<{ bidId: string; sentOn: string; createdAt: string }>
}): Map<string, SpreadStop> {
  const out = new Map<string, SpreadStop>()
  const day = input.workDate
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return out
  for (const b of input.bids) {
    const sentOn = (b.sentOn ?? '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sentOn) || sentOn > day) continue
    if (sentOn < day) {
      out.set(b.id, Number.NEGATIVE_INFINITY)
      continue
    }
    const moments = input.sends
      .filter((s) => s.bidId === b.id && s.sentOn.slice(0, 10) === day && calendarYmdInAppTzFromIso(s.createdAt) === day)
      .map((s) => Date.parse(s.createdAt))
      .filter((ms) => Number.isFinite(ms))
    out.set(b.id, moments.length ? Math.min(...moments) : 'last-touch')
  }
  return out
}
