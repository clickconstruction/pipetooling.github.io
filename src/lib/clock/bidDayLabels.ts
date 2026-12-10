/**
 * The bids of a day as labels on a session (punch list #469, to-dos/bids-on-my-time). The clock-out list of punch
 * list #445 keeps a person's day as rows in `bid_day_entries`. This file turns one person's kept rows for one day,
 * and that day's clock sessions, into what a session draws beside its hours: one label a bid with what was done on
 * it, one sentence that sums the session with its values marked, and a bar of where the bids fell. Pure.
 *
 * What a label claims. *Changed* is a bid the person changed. *Opened* is a bid that was in front with nothing of
 * theirs changed. *Added* is a bid the person put on the list by hand, with nothing of it seen. A size is rough,
 * shows only from five minutes up, and is never a figure to bill by or to judge a person by.
 *
 * What the bar claims. A block is as wide as the seconds the app saw that bid in front, set at the start of the
 * five minutes it was seen in. So the blocks of a session add up to the time the sentence says, and never to more
 * than the session. Grey is time the app did not see.
 *
 * The whole session, spread (punch list #475, the owner's ask of 2026-12-09). On a session whose quiet time is spread
 * (`bidDaySpread.ts`), a label says two times, *seen* and *likely*, the bar draws the likely time as lighter blocks of
 * the bid's colour, and the sentence says how much was seen and where the rest went. The likely times of a session
 * add up to its length. Seen stays seen: a guess never takes a block's place.
 *
 * What the person said (pick 3 of that ask). A person may say where a quiet stretch went: to a bid of the day, or to
 * no bid. A label then says three times, *seen*, *said* and *likely*, the bar draws the said time as a band at full
 * strength, and each quiet stretch of five minutes or more is a line the person's own day can change.
 */

import { denverHourMarksBetween, formatDenverTimeOnly } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { BID_DAY_COLORS, bidDaySize, bidDayTabLabel } from './bidDay'
import { minutesThatAddUp, spreadBidDay, spreadShortTime, type SessionSpread, type SpreadSaid, type SpreadStop, type SpreadTouch } from './bidDaySpread'

const BUCKET_MS = 5 * 60_000
/** A label says a size only from here up. Under it, *1 minute* may be a few seconds. */
export const LABEL_SIZE_MIN_SECONDS = 300
/** A quiet stretch is a line of its own from here up. A shorter one is a pause inside the work on a bid. */
export const QUIET_LINE_MIN_MS = 5 * 60_000

/** Where the person said a stretch of the day went, as the table holds it: to a bid, or to no bid when null. */
export type BidDaySaidStretch = { fromMs: number; toMs: number; bidId: string | null }

/** One row of `bid_day_entries` as a reader holds it. */
export type BidDayKeptRow = {
  bidId: string
  state: 'kept' | 'off'
  source: 'app' | 'person'
  /** The rough seconds the clock-out list showed for the whole day. */
  seenSeconds: number | null
  /** Tab keys, the most time first. */
  tabs: readonly string[]
  changes: number
  /**
   * Where in the day the bid was seen: pairs of the start of a five-minute stretch in ms and the seconds seen in it.
   * Null on a row kept before the stretches were saved with the list, which draws its label and no block.
   */
  seen: ReadonlyArray<readonly [number, number]> | null
}

/**
 * One clock session of the day. Leave out a rejected or a revoked one. `spreads` says its quiet time is spread over
 * the day's bids (punch list #475): a session on the office job or on no job, not clocked onto a bid.
 */
export type BidDaySessionSpan = { id: string; inMs: number; outMs: number | null; spreads?: boolean }

/** A bid's number and its name, apart: 'BP905' and 'Ridgeway Medical Office'. */
export type BidLabelName = { number: string; name: string; jobLabel?: string | null }

export type BidDayLabelKind = 'changed' | 'opened' | 'added'

export type BidDayLabel = {
  bidId: string
  number: string
  name: string
  /** Shown beside the name when the bid opened a job: 'J1007'. */
  jobLabel: string | null
  kind: BidDayLabelKind
  /** What was done, in a word or two: 'priced', 'follow-up', 'added'. */
  did: string
  /** '55 minutes', or '' under five minutes. */
  size: string
  color: string
  /** Seconds seen inside this session, or the day's rough seconds when the stretches were never saved. */
  seconds: number
  /** What a pressed label says, with its values marked for `ValueSentence`. */
  detail: string
  /**
   * On a session that is spread: the times a label says, marked for `ValueSentence`, as 'seen 25 min · likely
   * 2 h 22 m', with 'said 40 min' between them when the person placed quiet time on the bid. The likely time is the
   * bid's whole time in the session, the seen and the said in it. '' on any other session, which says `size`.
   */
  times: string
  /** The bid's whole likely seconds in the session, the seen and the said in them. 0 on a session that is not spread. */
  likelySeconds: number
  /** The quiet seconds the person placed on the bid in this session. */
  saidSeconds: number
}

/**
 * One quiet stretch of a session that is spread, as a line: when it was, how long, and where it went. `by` says who
 * placed it: the app's guess, or the person. `bidId` is null for time on no bid.
 */
export type BidDayQuietStretch = {
  fromMs: number
  toMs: number
  by: 'guess' | 'said'
  bidId: string | null
  /** '10:05 AM to 11:40 AM' */
  when: string
  /** '1 h 35 m' */
  length: string
  /** 'BP905 · Ridgeway Medical Office', or 'Not on a bid'. */
  where: string
  /** The bid's colour, or null on no bid. */
  color: string | null
}

export type BidDayBarBlock = { bidId: string; leftPct: number; widthPct: number; color: string; changed: boolean; title: string }
export type BidDayBarTick = { pct: number; label: string }
export type BidDayBar = {
  startMs: number
  endMs: number
  blocks: BidDayBarBlock[]
  /** The likely time of a session that is spread, drawn lighter and under the blocks. Empty on any other session. */
  likely: BidDayBarBlock[]
  /** The quiet time the person placed, drawn as a band at full strength. One on no bid has no `bidId` and no colour. */
  said: BidDayBarBlock[]
  ticks: BidDayBarTick[]
}

export type SessionBidLabels = {
  sessionId: string
  /** Most work first: changed, then opened, then added. */
  labels: BidDayLabel[]
  /** The session in one line, its values marked with `val`. */
  sentence: string
  /** Null when no row of the day kept its stretches. */
  bar: BidDayBar | null
  /** The seconds the sentence says: the sum of the bar's blocks. */
  seenSeconds: number
  /** Whether the session's quiet time is spread over its bids. The two below are 0 when it is not. */
  spread: boolean
  /** Quiet seconds given to a bid as likely time. */
  likelySeconds: number
  /** Quiet seconds that went to no bid: after a bid was sent, with no bid opened after it. */
  noneSeconds: number
  /** Quiet seconds the person placed on a bid. */
  saidSeconds: number
  /** Quiet seconds the person marked as on no bid. */
  saidNoneSeconds: number
  /** The session's quiet stretches in order, each a line. Empty on a session that is not spread. */
  quiet: BidDayQuietStretch[]
}

const DID: Record<string, string> = {
  counts: 'counted',
  takeoffs: 'takeoff',
  labor: 'labor',
  pricing: 'priced',
  'cover-letter': 'cover letter',
  submittals: 'submittals',
  rfi: 'RFI',
  'change-order': 'change order',
  'lien-release': 'lien release',
  'submission-followup': 'follow-up',
  'bid-board': 'Bid Board',
  'edit-bid': 'edited',
  versions: 'versions',
  counttooling: 'in CountTooling',
}

/** What was done on a bid, from the tab it spent the most on: 'pricing' -> 'priced'. */
export function bidDayDidWord(kind: BidDayLabelKind, tabs: readonly string[]): string {
  if (kind === 'added') return 'added'
  const tab = tabs.find(Boolean)
  if (!tab) return kind === 'changed' ? 'changed' : 'opened'
  return DID[tab] ?? bidDayTabLabel(tab).toLowerCase()
}

/** A label's size: nothing under five minutes, to five minutes under an hour, to the half hour above. */
export function bidDayLabelSize(seconds: number): string {
  if (!(seconds >= LABEL_SIZE_MIN_SECONDS)) return ''
  const minutes = seconds / 60
  if (minutes < 57.5) return `${Math.max(5, Math.round(minutes / 5) * 5)} minutes`
  return bidDaySize(seconds)
}

/** Time the app saw, to the minute: 'under a minute', '35 minutes', '1 hour 20 minutes'. */
export function bidDaySeenWords(seconds: number): string {
  if (!(seconds > 0)) return 'no time'
  if (seconds < 60) return 'under a minute'
  const total = Math.round(seconds / 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  const hours = h === 0 ? '' : h === 1 ? '1 hour' : `${h} hours`
  const minutes = m === 0 ? '' : m === 1 ? '1 minute' : `${m} minutes`
  return [hours, minutes].filter(Boolean).join(' ')
}

/** A session's length as the row says it: '7h 29m', '45m'. */
export function sessionLengthWords(ms: number): string {
  const total = Math.max(0, Math.round(ms / 60_000))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

const clockWords = (ms: number): string => formatDenverTimeOnly(ms).replace(/\s?[AP]M$/i, '')

/** The hours under the bar: its two ends, and whole hours between them, few enough to read. */
function barTicks(startMs: number, endMs: number): BidDayBarTick[] {
  const span = endMs - startMs
  const ticks: BidDayBarTick[] = [{ pct: 0, label: clockWords(startMs) }]
  const marks = denverHourMarksBetween(startMs, endMs)
  const step = marks.length <= 4 ? 1 : marks.length <= 8 ? 2 : marks.length <= 12 ? 3 : 4
  for (const mark of marks) {
    const pct = ((mark.ms - startMs) / span) * 100
    // An hour that would sit on top of an end's own time is left out. The bar is narrow in a table's cell, and a
    // time is about an eighth of it wide, so an hour needs a fifth of the bar between it and an end.
    if (pct < 20 || pct > 80) continue
    if (step > 1 && (Number.parseInt(mark.label, 10) || 0) % step !== 0) continue
    ticks.push({ pct, label: clockWords(mark.ms) })
  }
  ticks.push({ pct: 100, label: clockWords(endMs) })
  return ticks
}

function detailWords(kind: BidDayLabelKind, row: BidDayKeptRow, size: string): string {
  if (kind === 'added') return 'Added by hand at clock out. The app saw nothing of it.'
  const tabs = row.tabs.map(bidDayTabLabel).filter(Boolean).slice(0, 2).join(' and ')
  if (kind === 'opened') return tabs ? `Opened on ${val('tabs', tabs)}. Nothing changed.` : 'Opened. Nothing changed.'
  const count = val('changes', row.changes === 1 ? '1 change' : `${row.changes} changes`)
  const first = tabs ? `${count} on ${val('tabs', tabs)}.` : `${count}.`
  return size ? `${first} In front for about ${val('size', size)}.` : first
}

/** What a pressed label adds on a session that is spread: where the bid's likely time comes from. */
function spreadDetailWords(input: { seenMin: number; saidMin: number; likelyMin: number; sent: boolean }): string {
  const quiet = Math.max(0, input.likelyMin - input.seenMin)
  const sent = input.sent ? ' It was sent, so no quiet time after that goes to it.' : ''
  if (!(quiet > 0)) return `No quiet time went to it.${sent}`
  const said = input.saidMin > 0 ? ` ${val('said', spreadShortTime(Math.min(input.saidMin, quiet)))} of the quiet time was placed by hand.` : ''
  return `Likely ${val('likely', spreadShortTime(input.likelyMin))} in all. ${val('quiet', spreadShortTime(quiet))} of that is quiet time.${said}${sent}`
}

/** The times of a label on a session that is spread: 'seen 25 min · said 40 min · likely 2 h 22 m'. */
function spreadTimesWords(seenSeconds: number, saidMin: number, likelyMin: number): string {
  const parts: string[] = []
  if (seenSeconds > 0) parts.push(`seen ${val('seen', seenSeconds < LABEL_SIZE_MIN_SECONDS ? 'under 5 min' : spreadShortTime(seenSeconds / 60))}`)
  if (saidMin > 0) parts.push(`said ${val('said', spreadShortTime(saidMin))}`)
  parts.push(`likely ${val('likely', spreadShortTime(likelyMin))}`)
  return parts.join(' · ')
}

const KIND_RANK: Record<BidDayLabelKind, number> = { changed: 0, opened: 1, added: 2 }

/** The words for quiet time that is on no bid, wherever a person picks it or reads it. */
export const NOT_ON_A_BID = 'Not on a bid'

/**
 * A day's kept bids in the day's order, each with its colour. The order gives a bid its colour: as each first shows
 * in the day, then the ones never seen, the app's before a person's. A bid taken off the list is left out. One place
 * says this, so a session's labels, its bar and the strip in a day's cell of People → Hours (punch list #488) draw a
 * bid in one colour.
 */
export function bidDayColorOrder(rows: readonly BidDayKeptRow[]): Array<{ row: BidDayKeptRow; color: string }> {
  const byBid = new Map<string, BidDayKeptRow>()
  for (const r of rows) if (r.bidId && r.state === 'kept') byBid.set(r.bidId, r)
  const firstSeen = (r: BidDayKeptRow): number => {
    const starts = (r.seen ?? []).filter((p) => p[1] > 0).map((p) => p[0])
    return starts.length ? Math.min(...starts) : Number.POSITIVE_INFINITY
  }
  return [...byBid.values()]
    .sort((a, b) => firstSeen(a) - firstSeen(b) || (a.source === b.source ? 0 : a.source === 'app' ? -1 : 1) || a.bidId.localeCompare(b.bidId))
    .map((row, i) => ({ row, color: BID_DAY_COLORS[i % BID_DAY_COLORS.length] ?? BID_DAY_COLORS[0] }))
}

function sentenceWords(
  labels: readonly BidDayLabel[],
  seen: { known: boolean; seconds: number },
  lengthMs: number,
  spread?: { likelyMin: number; noneMin: number; saidMin?: number; saidNoneMin?: number } | null,
): string {
  const n = labels.length
  const count = (kind: BidDayLabelKind) => labels.filter((l) => l.kind === kind).length
  const kinds = [
    [count('changed'), 'changed'],
    [count('opened'), 'opened'],
    [count('added'), 'added'],
  ]
    .filter(([c]) => (c as number) > 0)
    .map(([c, word]) => `${val(word as string, String(c))} ${word}`)
    .join(', ')
  const head = `${val('bids', n === 1 ? '1 bid' : `${n} bids`)}. ${kinds}.`
  const rule = 'A quiet stretch goes to the bid opened next.'
  const sent = spread && spread.noneMin > 0 ? ` ${val('none', bidDaySeenWords(spread.noneMin * 60))} after a bid was sent goes to no bid.` : ''
  // What the person placed: the part of the likely time they gave to a bid, then the time they marked as on no bid.
  const saidBid = spread && (spread.saidMin ?? 0) > 0 ? ` ${val('said', bidDaySeenWords((spread.saidMin ?? 0) * 60))} of it was placed by hand.` : ''
  const saidNone = spread && (spread.saidNoneMin ?? 0) > 0 ? ` ${val('said-none', bidDaySeenWords((spread.saidNoneMin ?? 0) * 60))} was marked as not on a bid.` : ''
  const none = `${saidNone}${sent}`
  if (!(seen.seconds > 0)) {
    const base = `${head} The app saw none of it in Bids.`
    if (!spread || !(spread.likelyMin > 0)) return `${base}${none}`
    return `${base} Its ${val('likely', bidDaySeenWords(spread.likelyMin * 60))} is likely time. ${rule}${saidBid}${none}`
  }
  if (!seen.known) return `${head} Seen in Bids for about ${val('seen', bidDaySeenWords(seen.seconds))} that day.`
  const base = `${head} Seen in Bids for ${val('seen', bidDaySeenWords(seen.seconds))} of ${sessionLengthWords(lengthMs)}.`
  if (!spread) return base
  const likely = spread.likelyMin > 0 ? ` The other ${val('likely', bidDaySeenWords(spread.likelyMin * 60))} is likely time. ${rule}${saidBid}` : ''
  return `${base}${likely}${none}`
}

/**
 * One person's day as labels, a session at a time. A bid shows on each session it was seen in, with the time seen
 * there. A bid with no block inside any session, one added by hand or one kept before the stretches were saved, shows
 * on the day's last session. A session with no bid has no entry, and its row draws as it always has.
 */
export function buildSessionBidLabels(input: {
  rows: readonly BidDayKeptRow[]
  sessions: readonly BidDaySessionSpan[]
  nowMs: number
  nameOf: (bidId: string) => BidLabelName
  /** When a bid of the day stopped earning quiet time, for the sessions that are spread: see `SpreadStop`. */
  stops?: ReadonlyMap<string, SpreadStop>
  /** What the person said of the day's quiet time. One that names a bid off the day's list is not read. */
  said?: readonly BidDaySaidStretch[]
}): Map<string, SessionBidLabels> {
  const out = new Map<string, SessionBidLabels>()
  const ordered = bidDayColorOrder(input.rows)
  const sessions = input.sessions
    .filter((s) => Number.isFinite(s.inMs))
    .map((s) => {
      const end = s.outMs != null && Number.isFinite(s.outMs) ? s.outMs : input.nowMs
      return { id: s.id, inMs: s.inMs, endMs: end > s.inMs ? end : s.inMs + 60_000, spreads: s.spreads === true }
    })
    .sort((a, b) => a.inMs - b.inMs || a.id.localeCompare(b.id))
  if (ordered.length === 0 || sessions.length === 0) return out

  // The day's order gives a bid its colour (`bidDayColorOrder`).
  const dayOrder = ordered.map((o) => o.row)
  const colorOf = new Map<string, string>(ordered.map((o) => [o.row.bidId, o.color]))
  const known = dayOrder.some((r) => r.seen != null)

  // Every five minutes of the day that holds a bid, with what each bid was seen for in it, in the day's order.
  const buckets = new Map<number, Array<{ bidId: string; ms: number }>>()
  for (const r of dayOrder) {
    for (const [at, seconds] of r.seen ?? []) {
      if (!Number.isFinite(at) || !(seconds > 0)) continue
      const bucket = Math.floor(at / BUCKET_MS) * BUCKET_MS
      const list = buckets.get(bucket) ?? []
      const mine = list.find((x) => x.bidId === r.bidId)
      if (mine) mine.ms = Math.min(BUCKET_MS, mine.ms + seconds * 1000)
      else list.push({ bidId: r.bidId, ms: Math.min(BUCKET_MS, seconds * 1000) })
      buckets.set(bucket, list)
    }
  }
  const bucketStarts = [...buckets.keys()].sort((a, b) => a - b)

  type Laid = { bidId: string; from: number; to: number }
  const laidBySession = new Map<string, Laid[]>()
  const secondsBySession = new Map<string, Map<string, number>>()
  const placed = new Set<string>()
  for (const s of sessions) {
    const laid: Laid[] = []
    const seconds = new Map<string, number>()
    for (const bucket of bucketStarts) {
      const from = Math.max(bucket, s.inMs)
      const room = Math.min(bucket + BUCKET_MS, s.endMs) - from
      if (!(room > 0)) continue
      const items = buckets.get(bucket) ?? []
      const want = items.reduce((sum, x) => sum + x.ms, 0)
      const scale = want > room ? room / want : 1
      let cursor = from
      for (const x of items) {
        const width = x.ms * scale
        if (!(width > 0)) continue
        const last = laid[laid.length - 1]
        if (last && last.bidId === x.bidId && Math.abs(last.to - cursor) < 1) last.to = cursor + width
        else laid.push({ bidId: x.bidId, from: cursor, to: cursor + width })
        seconds.set(x.bidId, (seconds.get(x.bidId) ?? 0) + width / 1000)
        placed.add(x.bidId)
        cursor += width
      }
    }
    laidBySession.set(s.id, laid)
    secondsBySession.set(s.id, seconds)
  }

  // The whole session, spread: the quiet time of each session that asks for it, given to the bid opened next.
  const spreads: Map<string, SessionSpread> = sessions.some((s) => s.spreads)
    ? spreadBidDay({
        sessions: sessions.map((s) => ({
          id: s.id,
          inMs: s.inMs,
          endMs: s.endMs,
          spreads: s.spreads,
          touches: (laidBySession.get(s.id) ?? []).map((b): SpreadTouch => ({ bidId: b.bidId, from: b.from, to: b.to })),
        })),
        stops: input.stops,
        // A bid taken off the list since is no bid of the day: its stretch goes back to the guess.
        said: (input.said ?? [])
          .filter((x) => x.bidId == null || colorOf.has(x.bidId))
          .map((x): SpreadSaid => ({ from: x.fromMs, to: x.toMs, bidId: x.bidId })),
      })
    : new Map()

  const lastSession = sessions[sessions.length - 1]
  for (const s of sessions) {
    const seconds = secondsBySession.get(s.id) ?? new Map<string, number>()
    const spread = spreads.get(s.id) ?? null
    const here = dayOrder.filter((r) => seconds.has(r.bidId) || spread?.byBid.has(r.bidId) || (s === lastSession && !placed.has(r.bidId)))
    if (here.length === 0) continue
    const lengthMs = s.endMs - s.inMs
    // Each bid's likely minutes, and the minutes on no bid, rounded so that they add up to the session's own.
    const likelyMin = new Map<string, number>()
    let noneMin = 0
    let saidNoneMin = 0
    if (spread) {
      const ids = [...spread.byBid.keys()]
      const whole = (id: string) => {
        const b = spread.byBid.get(id)
        return (b?.seenMs ?? 0) + (b?.saidMs ?? 0) + (b?.likelyMs ?? 0)
      }
      const minutes = minutesThatAddUp([...ids.map(whole), spread.noneMs, spread.saidNoneMs], lengthMs)
      ids.forEach((id, i) => likelyMin.set(id, minutes[i] ?? 0))
      noneMin = minutes[ids.length] ?? 0
      saidNoneMin = minutes[ids.length + 1] ?? 0
    }
    const labels: BidDayLabel[] = here.map((r) => {
      const kind: BidDayLabelKind = r.source === 'person' ? 'added' : r.changes > 0 ? 'changed' : 'opened'
      const sec = seconds.get(r.bidId) ?? (kind === 'added' ? 0 : Math.max(0, r.seenSeconds ?? 0))
      const size = bidDayLabelSize(sec)
      const name = input.nameOf(r.bidId)
      const mine = spread?.byBid.get(r.bidId)
      const likely = likelyMin.get(r.bidId) ?? 0
      const saidMin = Math.min(likely, Math.round((mine?.saidMs ?? 0) / 60_000))
      const base = detailWords(kind, r, size)
      return {
        bidId: r.bidId,
        number: name.number,
        name: name.name,
        jobLabel: name.jobLabel ?? null,
        kind,
        did: bidDayDidWord(kind, r.tabs),
        size,
        color: colorOf.get(r.bidId) ?? BID_DAY_COLORS[0],
        seconds: sec,
        detail:
          spread && mine
            ? `${base} ${spreadDetailWords({ seenMin: Math.round(mine.seenMs / 60_000), saidMin, likelyMin: likely, sent: input.stops?.has(r.bidId) === true })}`
            : base,
        times: spread && mine ? spreadTimesWords(mine.seenMs / 1000, saidMin, likely) : '',
        likelySeconds: spread && mine ? (mine.seenMs + mine.saidMs + mine.likelyMs) / 1000 : 0,
        saidSeconds: spread && mine ? mine.saidMs / 1000 : 0,
      }
    })
    labels.sort(
      (a, b) =>
        KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
        b.likelySeconds - a.likelySeconds ||
        b.seconds - a.seconds ||
        a.number.localeCompare(b.number) ||
        a.bidId.localeCompare(b.bidId),
    )

    const laid = laidBySession.get(s.id) ?? []
    const blockSeconds = laid.reduce((sum, b) => sum + (b.to - b.from) / 1000, 0)
    // With no stretch kept, the day's rough seconds stand in, and never for more than the session.
    const seenSeconds = known ? blockSeconds : Math.min(lengthMs / 1000, labels.reduce((sum, l) => sum + l.seconds, 0))
    const changed = new Set(labels.filter((l) => l.kind === 'changed').map((l) => l.bidId))
    const titleOf = new Map(labels.map((l) => [l.bidId, `${l.number} · ${l.name}`]))
    const bar: BidDayBar | null = known
      ? {
          startMs: s.inMs,
          endMs: s.endMs,
          blocks: laid.map((b) => ({
            bidId: b.bidId,
            leftPct: ((b.from - s.inMs) / lengthMs) * 100,
            widthPct: ((b.to - b.from) / lengthMs) * 100,
            color: colorOf.get(b.bidId) ?? BID_DAY_COLORS[0],
            changed: changed.has(b.bidId),
            title: titleOf.get(b.bidId) ?? '',
          })),
          likely: (spread?.stretches ?? [])
            .filter((st) => st.kind === 'likely' && st.bidId)
            .map((st) => ({
              bidId: st.bidId ?? '',
              leftPct: ((st.from - s.inMs) / lengthMs) * 100,
              widthPct: ((st.to - st.from) / lengthMs) * 100,
              color: colorOf.get(st.bidId ?? '') ?? BID_DAY_COLORS[0],
              changed: changed.has(st.bidId ?? ''),
              title: `${titleOf.get(st.bidId ?? '') ?? ''} · likely`,
            })),
          said: (spread?.stretches ?? [])
            .filter((st) => st.kind === 'said')
            .map((st) => ({
              bidId: st.bidId ?? '',
              leftPct: ((st.from - s.inMs) / lengthMs) * 100,
              widthPct: ((st.to - st.from) / lengthMs) * 100,
              color: st.bidId ? (colorOf.get(st.bidId) ?? BID_DAY_COLORS[0]) : '',
              changed: st.bidId ? changed.has(st.bidId) : false,
              title: st.bidId ? `${titleOf.get(st.bidId) ?? ''} · said` : 'Not on a bid · said',
            })),
          ticks: barTicks(s.inMs, s.endMs),
        }
      : null
    // The sentence's likely minutes are the session's minutes less the seen and the ones on no bid, so they add up.
    const spreadMin = spread
      ? {
          likelyMin: Math.max(0, Math.round(lengthMs / 60_000) - Math.round(seenSeconds / 60) - noneMin - saidNoneMin),
          noneMin,
          saidMin: Math.round(spread.saidMs / 60_000),
          saidNoneMin,
        }
      : null
    // Each quiet stretch as a line. A short one the app guessed is a pause inside a bid, and gets no line.
    const quiet: BidDayQuietStretch[] = (spread?.stretches ?? [])
      .filter((st) => st.kind !== 'seen' && (st.kind === 'said' ? st.to - st.from >= 60_000 : st.to - st.from >= QUIET_LINE_MIN_MS))
      .map((st) => ({
        fromMs: st.from,
        toMs: st.to,
        by: st.kind === 'said' ? 'said' : 'guess',
        bidId: st.bidId,
        when: `${formatDenverTimeOnly(st.from)} to ${formatDenverTimeOnly(st.to)}`,
        length: spreadShortTime((st.to - st.from) / 60_000),
        where: st.bidId ? (titleOf.get(st.bidId) ?? 'A bid') : NOT_ON_A_BID,
        color: st.bidId ? (colorOf.get(st.bidId) ?? null) : null,
      }))
    out.set(s.id, {
      sessionId: s.id,
      labels,
      sentence: sentenceWords(labels, { known, seconds: seenSeconds }, lengthMs, spreadMin),
      bar,
      seenSeconds,
      spread: spread != null,
      likelySeconds: spread ? spread.likelyMs / 1000 : 0,
      noneSeconds: spread ? spread.noneMs / 1000 : 0,
      saidSeconds: spread ? spread.saidMs / 1000 : 0,
      saidNoneSeconds: spread ? spread.saidNoneMs / 1000 : 0,
      quiet,
    })
  }
  return out
}

/** How many labels a session shows before the press that opens the rest. */
export const LABELS_SHOWN = 3

/** The press that opens the rest, and the one that folds them: 'All 9 bids', 'Fewer'. '' when all already show. */
export function bidDayMoreLabel(total: number, open: boolean): string {
  if (!(total > LABELS_SHOWN)) return ''
  return open ? 'Fewer' : `All ${total} bids`
}

/**
 * What the job's place says on a session whose day reads as its bids. The owner, 2026-12-02: a day spent on bids is
 * to look like the bids worked on, not like the office job the clock was on. So a session with labels that sits on
 * the office job, or on no job at all, says 'Bids · 9'. A session clocked onto a bid already names its bid, and one
 * on a job in the field keeps its job, since that is where its hours go. Null leaves the job's own words. It changes
 * what the row says and nothing about where the hours are costed.
 */
export function bidDayJobWords(input: { bids: number; onBid: boolean; jobId: string | null; officeJobId: string | null }): string | null {
  if (!(input.bids > 0) || input.onBid) return null
  if (input.jobId && input.jobId !== input.officeJobId) return null
  return bidDayCountWords(input.bids)
}

/** The words of a day's count of bids, wherever a day reads as its bids: 'Bids · 9'. */
export function bidDayCountWords(count: number): string {
  return `Bids · ${count}`
}

/**
 * A kept row's stretches as the table holds them, for the kernel: pairs of [start in seconds since 1970, seconds
 * seen] become [start in ms, seconds]. Null when the row was kept before the stretches were saved, or the value is
 * not a list. A pair that is not two numbers is left out.
 */
export function bidDaySeenFromDb(seen: unknown): Array<[number, number]> | null {
  if (!Array.isArray(seen)) return null
  const out: Array<[number, number]> = []
  for (const pair of seen) {
    if (!Array.isArray(pair)) continue
    const at: unknown = pair[0]
    const seconds: unknown = pair[1]
    if (typeof at !== 'number' || typeof seconds !== 'number' || !Number.isFinite(at) || !(seconds > 0)) continue
    out.push([at * 1000, Math.min(seconds, 300)])
  }
  return out
}

/** The words a session's labels put on the row, for the search of the list: each bid's number, name and job. */
export function bidLabelsSearchText(labels: SessionBidLabels | null | undefined): string {
  if (!labels) return ''
  return labels.labels.map((l) => [l.number, l.name, l.jobLabel ?? '', l.did].join(' ')).join(' ')
}

const LIST_SIZE = String.raw`\d+(?:\.5)? (?:minute|minutes|hour|hours)`
const LIST_REST = new RegExp(String.raw`^(?: \([^)]+\))?(?:: ${LIST_SIZE}(?:, .+)?)?$`)
const LIST_LINE_RENAMED = new RegExp(String.raw`^.+ · .+: ${LIST_SIZE}(?:, .+)?$`)

/**
 * The part of a session's note the clock-out list did not write. Until this card the list was written into the note,
 * one line a kept bid ('BP905 · Ridgeway Clinic (J1007): 5 minutes, Pricing'), with what the person typed after it.
 * A session whose day has kept rows draws those rows as labels, so its note shows only the typed part: the lines
 * from the top that name a bid of the list, or read as a line of the list for a bid renamed since, are left out.
 * Ask it only for a session with kept rows. Nothing in the database is rewritten.
 */
export function bidDayTypedNote(note: string | null | undefined, listNames: readonly string[]): string {
  const lines = (note ?? '').split('\n')
  const names = listNames.map((n) => n.trim()).filter(Boolean)
  let i = 0
  for (; i < lines.length; i++) {
    const line = (lines[i] ?? '').trim()
    const named = names.some((n) => line.startsWith(n) && LIST_REST.test(line.slice(n.length)))
    if (!named && !LIST_LINE_RENAMED.test(line)) break
  }
  return lines.slice(i).join('\n').trim()
}
