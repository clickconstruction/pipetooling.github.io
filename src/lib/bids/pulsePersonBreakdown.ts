/**
 * A person's breakdown on the Bid Board's Health section (punch list #509, PR 1): the bids behind every number
 * on their People card, in groups, with their win rate by the size of the bid and by GC against the company's.
 *
 * It writes no rule of its own. A bid is sent, won, lost or waiting as the card's kernel reads it
 * (`estimatingPulse.ts`), its dollars are the card's, the sizes are the Bridge's (`BID_SIZES`), and the age
 * rule is the Bridge's too (`BID_AGING`). So the sums under a role equal that role line on the card, and the
 * sums under both roles equal the card's header.
 *
 * The age rule is shown beside the card's rate, never in place of it: the card leaves a waiting bid out of
 * its rate, and `withAge` counts it as part lost by its age.
 */

import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { BID_AGING, BID_SIZES } from '../bridge/bidWins'
import { companyWeekStartSundayContaining, ymdDaysBetween, ymdFromDateLike } from '../../utils/dateUtils'
import { bidDollars, classifyPulseOutcome, PULSE_SMALL_SAMPLE_DECIDED, pulseWeekStarts, type PulseOutcome } from './estimatingPulse'

/** Which of the person's bids the breakdown reads: each bid once across both roles, or one role's. */
export type PulseBreakdownRole = 'both' | 'est' | 'am'

/** The role the person holds on one bid. */
export type PulseHeldAs = 'est' | 'am' | 'both'

export type PulseTally = { count: number; usd: number }

export type PulseBreakdownGroupId = 'won' | 'lost' | 'waiting' | 'waitingOld'

export type PulseBreakdownBid = {
  bidId: string
  usd: number
  /** The day it was sent, as written. */
  sentYmd: string
  heldAs: PulseHeldAs
  outcome: PulseOutcome
  /** Whole days since it was sent. 0 for a bid dated today or later. */
  ageDays: number
  /** The share the age rule counts as lost: 0 for a marked bid and for a young one. */
  lostShare: number
  gcKey: string
}

export type PulseRates = {
  won: PulseTally
  lost: PulseTally
  waiting: PulseTally
  /** Won over won plus lost, by count. Null with nothing decided. */
  byCount: number | null
  /** Won over won plus lost, by dollars. Null with no decided dollars. */
  byUsd: number | null
  /** The waiting dollars the age rule counts as lost. */
  agedLostUsd: number
  /** Won dollars over decided dollars plus the aged losses. Null when all three are 0. */
  withAge: number | null
  /** Fewer decided bids than the card's own small-sample line. */
  smallSample: boolean
}

export type PulseBreakdownGroup = { id: PulseBreakdownGroupId; count: number; usd: number; bids: PulseBreakdownBid[] }

export type PulseBreakdownSizeRow = {
  id: string
  label: string
  person: PulseRates
  /** The company's won rate by dollars in this size, over the same bids the board holds. */
  companyByUsd: number | null
}

export type PulseBreakdownGcRow = {
  gcKey: string
  label: string
  sent: number
  person: PulseRates
  /** The company's bids with this GC, over the same bids the board holds, the person's own included. */
  company: PulseRates
  /** The company's won rate by count with this GC. */
  companyByCount: number | null
  bidIds: string[]
}

/** The GCs past the busiest few, added up into one row. */
export type PulseBreakdownGcRest = {
  /** How many GCs the row stands for. */
  gcCount: number
  sent: number
  person: PulseRates
  /** The company's tallies over the same GCs, so its rate can carry the small-sample mark too. */
  company: PulseRates
  companyByCount: number | null
  rows: PulseBreakdownGcRow[]
}

export type PulseBreakdownWeek = { weekStart: string; wonUsd: number; waitUsd: number; lostUsd: number; bidIds: string[] }

export type PulsePersonBreakdown = {
  userId: string
  role: PulseBreakdownRole
  /** How many sent bids each pick would read, for the three pills. */
  roleCounts: Record<PulseBreakdownRole, number>
  touched: PulseTally
  rates: PulseRates
  company: PulseRates
  groups: PulseBreakdownGroup[]
  sizes: PulseBreakdownSizeRow[]
  gcs: PulseBreakdownGcRow[]
  /** Oldest first, every week of the window, an empty week included. */
  weeks: PulseBreakdownWeek[]
}

/** The youngest age the rule counts at all: a waiting bid this old or older is in the old group. */
export const PULSE_BREAKDOWN_OLD_DAYS = Math.min(...BID_AGING.map((a) => a.afterDays))

/** The address's name for the person whose breakdown is open: `/bids?tab=bid-board&person=<id>`. */
export const PULSE_BREAKDOWN_PARAM = 'person'

/** The cards in their own order, with the reader's card moved to the front. A reader with no card changes nothing. */
export function pulsePeopleWithReaderFirst<T extends { userId: string }>(people: ReadonlyArray<T>, readerId: string | null): T[] {
  const mine = readerId ? people.filter((p) => p.userId === readerId) : []
  return mine.length > 0 ? [...mine, ...people.filter((p) => p.userId !== readerId)] : [...people]
}

export const PULSE_BREAKDOWN_NO_GC_KEY = 'none'
export const PULSE_BREAKDOWN_NO_GC_LABEL = 'No GC named'

const AGING_OLDEST_FIRST = [...BID_AGING].sort((a, b) => b.afterDays - a.afterDays)

/** The share of a waiting bid the age rule counts as lost, by the days since it was sent. */
export function pulseLostShareAt(ageDays: number): number {
  return AGING_OLDEST_FIRST.find((a) => ageDays >= a.afterDays)?.lostShare ?? 0
}

/** The GC a bid was sent to: its customer, else its older GC row, else none. */
export function pulseBidGc(bid: Pick<BidWithBuilder, 'customers' | 'bids_gc_builders'>): { gcKey: string; label: string } {
  const customer = bid.customers
  const customerName = customer?.name?.trim()
  if (customer?.id && customerName) return { gcKey: `c:${customer.id}`, label: customerName }
  const gc = bid.bids_gc_builders
  const gcName = gc?.name?.trim()
  if (gc?.id && gcName) return { gcKey: `g:${gc.id}`, label: gcName }
  return { gcKey: PULSE_BREAKDOWN_NO_GC_KEY, label: PULSE_BREAKDOWN_NO_GC_LABEL }
}

const tally = (): PulseTally => ({ count: 0, usd: 0 })
const add = (t: PulseTally, usd: number): void => {
  t.count += 1
  t.usd += usd
}

/** The rates of three tallies and the waiting dollars the age rule counts as lost. */
function ratesFrom(won: PulseTally, lost: PulseTally, waiting: PulseTally, agedLostUsd: number): PulseRates {
  const decided = won.count + lost.count
  const decidedUsd = won.usd + lost.usd
  return {
    won,
    lost,
    waiting,
    byCount: decided > 0 ? won.count / decided : null,
    byUsd: decidedUsd > 0 ? won.usd / decidedUsd : null,
    agedLostUsd,
    withAge: decidedUsd + agedLostUsd > 0 ? won.usd / (decidedUsd + agedLostUsd) : null,
    smallSample: decided < PULSE_SMALL_SAMPLE_DECIDED,
  }
}

/** The rates over a set of bids, each counted once. */
export function pulseRatesOf(bids: ReadonlyArray<Pick<PulseBreakdownBid, 'usd' | 'outcome' | 'lostShare'>>): PulseRates {
  const won = tally()
  const lost = tally()
  const waiting = tally()
  let agedLostUsd = 0
  for (const b of bids) {
    if (b.outcome === 'won') add(won, b.usd)
    else if (b.outcome === 'lost') add(lost, b.usd)
    else {
      add(waiting, b.usd)
      agedLostUsd += b.usd * b.lostShare
    }
  }
  return ratesFrom(won, lost, waiting, agedLostUsd)
}

/** Several sets of bids as one, when no bid is in two of them: the tallies add, and the rates are read again. */
export function pulseRatesSum(list: ReadonlyArray<PulseRates>): PulseRates {
  const won = tally()
  const lost = tally()
  const waiting = tally()
  let agedLostUsd = 0
  for (const r of list) {
    for (const [into, from] of [[won, r.won], [lost, r.lost], [waiting, r.waiting]] as const) {
      into.count += from.count
      into.usd += from.usd
    }
    agedLostUsd += r.agedLostUsd
  }
  return ratesFrom(won, lost, waiting, agedLostUsd)
}

/** How many GCs the window lists before it folds the rest into one row. */
export const PULSE_BREAKDOWN_GCS_SHOWN = 5

/**
 * The GC rows as the window draws them: the busiest few, and the rest as one row. One GC past the few is not
 * folded, since a row that stands for one GC saves no room. A bid names one GC, so the rest's tallies add.
 */
export function foldPulseGcRows(gcs: ReadonlyArray<PulseBreakdownGcRow>, shown: number = PULSE_BREAKDOWN_GCS_SHOWN): { shown: PulseBreakdownGcRow[]; rest: PulseBreakdownGcRest | null } {
  if (gcs.length <= shown + 1) return { shown: [...gcs], rest: null }
  const rows = gcs.slice(shown)
  const company = pulseRatesSum(rows.map((g) => g.company))
  return {
    shown: gcs.slice(0, shown),
    rest: {
      gcCount: rows.length,
      sent: rows.reduce((n, g) => n + g.sent, 0),
      person: pulseRatesSum(rows.map((g) => g.person)),
      company,
      companyByCount: company.byCount,
      rows,
    },
  }
}

/** The index of the size a bid's dollars fall in, or -1 for a bid with no dollars, which sits in no size. */
const sizeIndexOf = (usd: number): number => (usd > 0 ? BID_SIZES.findIndex((s) => usd < s.underUsd) : -1)

const newestFirst = (a: PulseBreakdownBid, b: PulseBreakdownBid): number => b.sentYmd.localeCompare(a.sentYmd) || a.bidId.localeCompare(b.bidId)
const oldestFirst = (a: PulseBreakdownBid, b: PulseBreakdownBid): number => a.sentYmd.localeCompare(b.sentYmd) || a.bidId.localeCompare(b.bidId)

export function buildPulsePersonBreakdown(input: {
  /** The bids the board holds, under its trade and its filters: the same list the cards read. */
  bids: ReadonlyArray<BidWithBuilder>
  userId: string
  role: PulseBreakdownRole
  /** Today in company time, for a waiting bid's age. */
  todayYmd: string
  currentWeekStart: string
  windowWeeks: number
}): PulsePersonBreakdown {
  const { userId, role, todayYmd } = input
  type Sent = PulseBreakdownBid & { weekStart: string; isEst: boolean; isAm: boolean }
  const everyone: Sent[] = []
  const gcLabels = new Map<string, string>()
  for (const bid of input.bids) {
    // A sent bid, as the card's own kernel reads one: a send day with a company week.
    const sentYmd = bid.bid_date_sent ? ymdFromDateLike(bid.bid_date_sent) : ''
    if (!sentYmd) continue
    const weekStart = companyWeekStartSundayContaining(sentYmd)
    if (!weekStart) continue
    const outcome = classifyPulseOutcome(bid.outcome)
    const ageDays = Math.max(0, ymdDaysBetween(sentYmd, todayYmd) ?? 0)
    const isEst = bid.estimator_id === userId
    const isAm = bid.account_manager_id === userId
    const gc = pulseBidGc(bid)
    if (!gcLabels.has(gc.gcKey)) gcLabels.set(gc.gcKey, gc.label)
    everyone.push({
      bidId: bid.id,
      usd: bidDollars(bid),
      sentYmd,
      heldAs: isEst && isAm ? 'both' : isAm ? 'am' : 'est',
      outcome,
      ageDays,
      lostShare: outcome === 'wait' ? pulseLostShareAt(ageDays) : 0,
      gcKey: gc.gcKey,
      weekStart,
      isEst,
      isAm,
    })
  }

  const roleCounts: Record<PulseBreakdownRole, number> = { both: 0, est: 0, am: 0 }
  for (const b of everyone) {
    if (b.isEst || b.isAm) roleCounts.both += 1
    if (b.isEst) roleCounts.est += 1
    if (b.isAm) roleCounts.am += 1
  }
  const mine = everyone.filter((b) => (role === 'est' ? b.isEst : role === 'am' ? b.isAm : b.isEst || b.isAm))
  const strip = (b: Sent): PulseBreakdownBid => ({
    bidId: b.bidId,
    usd: b.usd,
    sentYmd: b.sentYmd,
    heldAs: b.heldAs,
    outcome: b.outcome,
    ageDays: b.ageDays,
    lostShare: b.lostShare,
    gcKey: b.gcKey,
  })

  const touched = tally()
  for (const b of mine) add(touched, b.usd)

  const groupOf = (b: Sent): PulseBreakdownGroupId =>
    b.outcome === 'won' ? 'won' : b.outcome === 'lost' ? 'lost' : b.ageDays >= PULSE_BREAKDOWN_OLD_DAYS ? 'waitingOld' : 'waiting'
  const groupIds: PulseBreakdownGroupId[] = ['won', 'lost', 'waiting', 'waitingOld']
  const groups = groupIds.map((id): PulseBreakdownGroup => {
    // The old group reads oldest first, since it is the list to chase. The others read newest first.
    const bids = mine.filter((b) => groupOf(b) === id).map(strip).sort(id === 'waitingOld' ? oldestFirst : newestFirst)
    return { id, count: bids.length, usd: bids.reduce((sum, b) => sum + b.usd, 0), bids }
  })

  const sizes = BID_SIZES.map((s, i): PulseBreakdownSizeRow => ({
    id: s.id,
    label: s.label,
    person: pulseRatesOf(mine.filter((b) => sizeIndexOf(b.usd) === i)),
    companyByUsd: pulseRatesOf(everyone.filter((b) => sizeIndexOf(b.usd) === i)).byUsd,
  }))

  const mineByGc = new Map<string, Sent[]>()
  for (const b of mine) {
    const list = mineByGc.get(b.gcKey)
    if (list) list.push(b)
    else mineByGc.set(b.gcKey, [b])
  }
  const gcs = [...mineByGc.entries()]
    .map(([gcKey, list]): PulseBreakdownGcRow => {
      const company = pulseRatesOf(everyone.filter((b) => b.gcKey === gcKey))
      return {
        gcKey,
        label: gcLabels.get(gcKey) ?? PULSE_BREAKDOWN_NO_GC_LABEL,
        sent: list.length,
        person: pulseRatesOf(list),
        company,
        companyByCount: company.byCount,
        bidIds: [...list].sort(newestFirst).map((b) => b.bidId),
      }
    })
    .sort((a, b) => b.sent - a.sent || a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }) || a.gcKey.localeCompare(b.gcKey))

  const weeks = pulseWeekStarts(input.currentWeekStart, input.windowWeeks).map((weekStart): PulseBreakdownWeek => {
    const inWeek = mine.filter((b) => b.weekStart === weekStart)
    const sum = (o: PulseOutcome): number => inWeek.reduce((s, b) => (b.outcome === o ? s + b.usd : s), 0)
    return { weekStart, wonUsd: sum('won'), waitUsd: sum('wait'), lostUsd: sum('lost'), bidIds: [...inWeek].sort(newestFirst).map((b) => b.bidId) }
  })

  return { userId, role, roleCounts, touched, rates: pulseRatesOf(mine), company: pulseRatesOf(everyone), groups, sizes, gcs, weeks }
}
