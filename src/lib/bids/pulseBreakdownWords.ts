/**
 * The words of a person's breakdown on the Bid Board's Health section (punch list #509, PR 2): each figure
 * with the rule that produced it, the role picks, the groups and a bid's line.
 *
 * A figure's rule is a sentence with its values marked by `val`, so the window draws them apart from the
 * words (`ValueSentence`). The sentences follow plain words: one idea each, none over 20 words.
 */

import { BID_AGING } from '../bridge/bidWins'
import { formatCurrency } from '../format'
import { val } from '../valuesInPlace'
import { formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { PULSE_SMALL_SAMPLE_DECIDED } from './estimatingPulse'
import type {
  PulseBreakdownBid,
  PulseBreakdownGroupId,
  PulseBreakdownRole,
  PulseHeldAs,
  PulsePersonBreakdown,
  PulseRates,
} from './pulsePersonBreakdown'

export const PULSE_BREAKDOWN_PRESS = 'Breakdown'
export const PULSE_BREAKDOWN_YOU = 'You'
export const PULSE_BREAKDOWN_FOLLOWS = 'Follows the board, with its trade and its filters.'
export const PULSE_BREAKDOWN_GROUPS_HEAD = 'The bids behind them'
export const PULSE_BREAKDOWN_GROUPS_HINT = 'Press a group to open it. Press a bid to open the bid.'
export const PULSE_BREAKDOWN_NUMBERS_HEAD = 'The numbers, and the rule behind each'

const usd = (n: number): string => `$${formatCurrency(n)}`
/** A share as a whole percent. A share that rounds to 0 and is not 0 says so. */
export const pulsePct = (share: number): string => (share > 0 && share < 0.005 ? 'under 1%' : `${Math.round(share * 100)}%`)
const bidsWord = (n: number): string => (n === 1 ? 'bid' : 'bids')

/** The window's name: the person's, or the reader's own. */
export function pulseBreakdownTitle(name: string): string {
  return `${name}: the bids behind the card`
}

/** The three role picks, with how many sent bids each reads. */
export function pulseBreakdownRolePicks(counts: PulsePersonBreakdown['roleCounts']): Array<{ role: PulseBreakdownRole; label: string }> {
  return [
    { role: 'both', label: 'Both roles, each bid once' },
    { role: 'est', label: `Estimator · ${counts.est}` },
    { role: 'am', label: `Account manager · ${counts.am}` },
  ]
}

/** The picks are shown only to a person who holds both roles. With one role there is nothing to pick. */
export function pulseBreakdownHasRolePick(counts: PulsePersonBreakdown['roleCounts']): boolean {
  return counts.est > 0 && counts.am > 0
}

export type PulseBreakdownLine = {
  key: 'touched' | 'worth' | 'won' | 'lost' | 'waiting' | 'byCount' | 'byUsd' | 'withAge'
  label: string
  /** The figure, as words. An amount carries its `$` and its cents. */
  value: string
  /** The rule behind it, its values marked. */
  why: string
  /** A line that opens a new block of lines draws a rule above itself. */
  opensBlock?: boolean
}

/** The age rule in one sentence, read from the Bridge's own two numbers. */
export function pulseAgeRuleSentence(): string {
  const steps = [...BID_AGING].sort((a, b) => a.afterDays - b.afterDays).map((a) => `${pulsePct(a.lostShare)} lost after ${a.afterDays} days`)
  return `A waiting bid counts as ${steps.join(' and ')}.`
}

function touchedWhy(name: string, role: PulseBreakdownRole): string {
  if (role === 'est') return `A sent bid that names ${name} as estimator.`
  if (role === 'am') return `A sent bid that names ${name} as account manager.`
  return `A sent bid that names ${name} as estimator or account manager. A bid held in both roles counts once.`
}

/** The rule behind *Worth*: `The bid value of those 5 bids.`, and `of that 1 bid.` for one. */
function worthWhy(count: number): string {
  return `The bid value of ${count === 1 ? 'that' : 'those'} ${val('count', String(count))} ${bidsWord(count)}.`
}

/** The eight figures, one a line, each with its rule. */
export function pulseBreakdownLines(b: PulsePersonBreakdown, name: string): PulseBreakdownLine[] {
  const { rates, touched } = b
  const decided = rates.won.count + rates.lost.count
  const decidedUsd = rates.won.usd + rates.lost.usd
  const small = decided > 0 && rates.smallSample ? ` Under ${PULSE_SMALL_SAMPLE_DECIDED} marked bids is a small sample.` : ''
  const nothingMarked = 'No bid is marked won or lost yet.'
  return [
    { key: 'touched', label: 'Bids touched', value: String(touched.count), why: touchedWhy(name, b.role) },
    { key: 'worth', label: 'Worth', value: usd(touched.usd), why: worthWhy(touched.count) },
    { key: 'won', label: 'Won', value: String(rates.won.count), why: `Marked won, or started or complete. Worth ${val('usd', usd(rates.won.usd))}.`, opensBlock: true },
    { key: 'lost', label: 'Lost', value: String(rates.lost.count), why: `Marked lost. Worth ${val('usd', usd(rates.lost.usd))}.` },
    { key: 'waiting', label: 'Waiting', value: String(rates.waiting.count), why: `Sent, with no mark yet. Worth ${val('usd', usd(rates.waiting.usd))}.` },
    {
      key: 'byCount',
      label: 'Won rate by count',
      value: rates.byCount != null ? pulsePct(rates.byCount) : '—',
      why: rates.byCount != null ? `${val('count', String(rates.won.count))} won of the ${val('count', String(decided))} marked. Waiting bids are left out.${small}` : nothingMarked,
      opensBlock: true,
    },
    {
      key: 'byUsd',
      label: 'Won rate by dollars',
      value: rates.byUsd != null ? pulsePct(rates.byUsd) : '—',
      why: rates.byUsd != null ? `${val('usd', usd(rates.won.usd))} won of ${val('usd', usd(decidedUsd))} marked.` : nothingMarked,
    },
    {
      key: 'withAge',
      label: 'With age counted',
      value: rates.withAge != null ? pulsePct(rates.withAge) : '—',
      why: rates.agedLostUsd > 0 ? `${pulseAgeRuleSentence()} That adds ${val('usd', usd(rates.agedLostUsd))} of losses.` : `${pulseAgeRuleSentence()} No waiting bid is that old.`,
    },
  ]
}

const GROUP_LABELS: Record<PulseBreakdownGroupId, string> = {
  won: 'Won',
  lost: 'Lost',
  waiting: 'Waiting, under 90 days',
  waitingOld: 'Waiting 90 days or more',
}

export const pulseBreakdownGroupLabel = (id: PulseBreakdownGroupId): string => GROUP_LABELS[id]

/** A group's count, as words: `8 bids`. */
export const pulseBreakdownGroupCount = (count: number): string => `${count} ${bidsWord(count)}`

/** The group the window opens on: the list to chase when it holds a bid, else the first group that does. */
export function pulseBreakdownOpenGroup(groups: PulsePersonBreakdown['groups']): PulseBreakdownGroupId | null {
  const old = groups.find((g) => g.id === 'waitingOld')
  if (old && old.count > 0) return 'waitingOld'
  return groups.find((g) => g.count > 0)?.id ?? null
}

const HELD_AS: Record<PulseHeldAs, string> = { est: 'estimator', am: 'account manager', both: 'both roles' }

/** The line under a bid's name: its GC, the day it was sent and how the person holds it. */
export function pulseBreakdownBidSub(bid: Pick<PulseBreakdownBid, 'sentYmd' | 'heldAs'>, gcLabel: string | null): string {
  const parts = [gcLabel, `sent ${formatWorkDateYmdMonthDayShort(bid.sentYmd)}`, HELD_AS[bid.heldAs]]
  return parts.filter((p): p is string => !!p).join(' · ')
}

/** A waiting bid's age, and the share the rule counts as lost once it counts any: `118 days · 50% lost`. */
export function pulseBreakdownBidAge(bid: Pick<PulseBreakdownBid, 'ageDays' | 'lostShare' | 'outcome'>): string | null {
  if (bid.outcome !== 'wait') return null
  const days = `${bid.ageDays} ${bid.ageDays === 1 ? 'day' : 'days'}`
  return bid.lostShare > 0 ? `${days} · ${pulsePct(bid.lostShare)} lost` : days
}

// ---------- By the size of the bid, against the company (punch list #509, PR 3) ----------

export const PULSE_BREAKDOWN_SIZES_HEAD = 'By the size of the bid, against the company'
export const PULSE_BREAKDOWN_COMPANY_KEY = 'The company'
export const PULSE_BREAKDOWN_NO_READ = 'no read'

/** The key over the size rows: whose the green bar is. */
export const pulseBreakdownSizeKey = (name: string): string => `${name}, won by dollars`

export type PulsePointsGap = {
  /** The person's whole percent less the company's, so the reader's own sum agrees with the two figures drawn. */
  points: number
  /** `+12 pts`, `−12 pts`, `0 pts`. */
  text: string
  /** The same in words, for a screen reader. */
  spoken: string
}

/** How far a person's rate sits from the company's, in whole points. Null when either has no read. */
export function pulsePointsGap(person: number | null, company: number | null): PulsePointsGap | null {
  if (person == null || company == null) return null
  const points = Math.round(person * 100) - Math.round(company * 100)
  const n = Math.abs(points)
  const unit = n === 1 ? 'pt' : 'pts'
  const spokenUnit = n === 1 ? 'point' : 'points'
  if (points === 0) return { points, text: `0 ${unit}`, spoken: 'Level with the company' }
  return points > 0
    ? { points, text: `+${n} ${unit}`, spoken: `${n} ${spokenUnit} above the company` }
    : { points, text: `−${n} ${unit}`, spoken: `${n} ${spokenUnit} below the company` }
}

/** A tally's count, with its dollars when it holds a bid: `3 won for $20,000.00`, `0 won`. */
const tallyWords = (t: { count: number; usd: number }, word: string): string =>
  t.count > 0 ? `${val('count', String(t.count))} ${word} for ${val('usd', usd(t.usd))}` : `${val('count', '0')} ${word}`

/** What a set of bids holds, as one sentence: `3 won for $20,000.00, 2 lost for $10,000.00, 4 with no mark.` */
export function pulseTalliesSentence(rates: Pick<PulseRates, 'won' | 'lost' | 'waiting'>): string {
  return `${tallyWords(rates.won, 'won')}, ${tallyWords(rates.lost, 'lost')}, ${val('count', String(rates.waiting.count))} with no mark.`
}

export type PulseBreakdownSizeLine = {
  id: string
  label: string
  /** The person's won rate by dollars in this size, as words: `67%`, or `no read` with nothing marked. */
  rate: string
  /** The same as a share, for the bar. Null with nothing marked. */
  personShare: number | null
  /** The company's share, for the mark on the bar. Null when the company has nothing marked in this size. */
  companyShare: number | null
  gap: PulsePointsGap | null
  /** What the person's bids of this size hold, then the company's rate, its values marked. */
  why: string
}

/** One line a size, the smallest first: the person's rate by dollars, the company's, and the gap between them. */
export function pulseBreakdownSizeLines(b: Pick<PulsePersonBreakdown, 'sizes'>): PulseBreakdownSizeLine[] {
  return b.sizes.map((s) => {
    const { person } = s
    const sent = person.won.count + person.lost.count + person.waiting.count
    const decided = person.won.count + person.lost.count
    const held = sent > 0 ? pulseTalliesSentence(person) : 'No sent bid of this size.'
    const small = decided > 0 && person.smallSample ? ' A small sample.' : ''
    const company = s.companyByUsd != null ? ` The company wins ${val('pct', pulsePct(s.companyByUsd))}.` : ' The company has none marked.'
    return {
      id: s.id,
      label: s.label,
      rate: person.byUsd != null ? pulsePct(person.byUsd) : PULSE_BREAKDOWN_NO_READ,
      personShare: person.byUsd,
      companyShare: s.companyByUsd,
      gap: pulsePointsGap(person.byUsd, s.companyByUsd),
      why: `${held}${small}${company}`,
    }
  })
}

// ---------- By GC, against the company (punch list #509, PR 3) ----------

export const PULSE_BREAKDOWN_GCS_HEAD = 'By GC, against the company'
export const PULSE_BREAKDOWN_GCS_HINT = 'Press a GC to list its bids.'
/** Finding 1075: the dash is said on the screen too. *None marked* alone was the cell's spoken name, which no eye reads. */
export const PULSE_BREAKDOWN_GCS_NOTE = `Won by count, among marked bids. A rate with * has under ${PULSE_SMALL_SAMPLE_DECIDED} marked bids. A dash means none is marked yet.`
export const PULSE_BREAKDOWN_NONE_MARKED = 'None marked'

/** The table's columns. The three marks are the card's own, and each carries its word for a screen reader. */
export const PULSE_BREAKDOWN_GC_COLUMNS = {
  gc: 'GC',
  sent: 'Sent',
  won: { mark: 'W', spoken: 'Won' },
  lost: { mark: 'L', spoken: 'Lost' },
  waiting: { mark: '⏳', spoken: 'Waiting' },
  company: 'Company',
} as const

/** The row that stands for the GCs past the busiest few: `4 more GCs`. */
export const pulseBreakdownGcMore = (gcCount: number): string => `${gcCount} more ${gcCount === 1 ? 'GC' : 'GCs'}`

/** What follows a rate read from a small sample. */
export const PULSE_BREAKDOWN_SMALL_MARK = ' *'

/** A rate by count in a cell, the person's or the company's: `57%`, `50% *` on a small sample, a dash with nothing marked. */
export function pulseRateCell(rates: Pick<PulseRates, 'byCount' | 'smallSample'>): string {
  if (rates.byCount == null) return '—'
  return `${pulsePct(rates.byCount)}${rates.smallSample ? PULSE_BREAKDOWN_SMALL_MARK : ''}`
}

/** The company's rate in a cell: `45%`, or a dash with nothing marked. */
export const pulseCompanyRateCell = (share: number | null): string => (share != null ? pulsePct(share) : '—')

// ---------- The weeks, and the window's address (punch list #509, PR 3) ----------

export const PULSE_BREAKDOWN_WEEKS_HEAD = 'The weeks'
export const PULSE_BREAKDOWN_THIS_WEEK = 'This week'
export const PULSE_BREAKDOWN_WEEKS_OLDER = 'The bids above are older.'

/** The line under the head: what the bars are, and what a week does. */
export const pulseBreakdownWeeksHint = (windowWeeks: number): string => `Dollars sent each week, the last ${windowWeeks}. Press a week to list its bids.`

/** What the block says when no week of the window holds a bid. */
export const pulseBreakdownWeeksEmpty = (windowWeeks: number): string => `No bid was sent in the last ${windowWeeks} weeks, in this view.`

export type PulseWeekPart = 'won' | 'wait' | 'lost'

/** The key under the bars, in the order the bars stack from the top. */
export const PULSE_BREAKDOWN_WEEKS_KEY: ReadonlyArray<{ id: PulseWeekPart; label: string }> = [
  { id: 'won', label: 'Won' },
  { id: 'wait', label: 'Waiting' },
  { id: 'lost', label: 'Lost' },
]

/** A week's name, by the Sunday it starts: `Week of Nov 29`. */
export const pulseBreakdownWeekName = (weekStart: string): string => `Week of ${formatWorkDateYmdMonthDayShort(weekStart)}`

export type PulseBreakdownWeekBar = {
  weekStart: string
  name: string
  /** The week in full, for a screen reader and a mouse: `Week of Nov 29: 3 bids, $420,000.00 sent`. */
  spoken: string
  count: number
  totalUsd: number
  /** The bar's height as a share of the tallest week's, 0 for an empty week. A root scale, as the board's chart, so one huge week does not flatten the rest. */
  height: number
  /** The bar's parts from the top down, each as a share of the bar. A part with no dollars is left out. */
  parts: Array<{ id: PulseWeekPart; share: number }>
  bidIds: string[]
}

/** The weeks as bars, oldest first. */
export function pulseBreakdownWeekBars(weeks: PulsePersonBreakdown['weeks']): PulseBreakdownWeekBar[] {
  const totalOf = (w: PulsePersonBreakdown['weeks'][number]): number => w.wonUsd + w.waitUsd + w.lostUsd
  const max = Math.max(0, ...weeks.map(totalOf))
  return weeks.map((w) => {
    const totalUsd = totalOf(w)
    const count = w.bidIds.length
    const name = pulseBreakdownWeekName(w.weekStart)
    const parts: PulseBreakdownWeekBar['parts'] = []
    if (totalUsd > 0) {
      for (const [id, usdOfPart] of [['won', w.wonUsd], ['wait', w.waitUsd], ['lost', w.lostUsd]] as const) {
        if (usdOfPart > 0) parts.push({ id, share: usdOfPart / totalUsd })
      }
    }
    return {
      weekStart: w.weekStart,
      name,
      spoken: count > 0 ? `${name}: ${count} ${bidsWord(count)}, ${usd(totalUsd)} sent` : `${name}: no bid sent`,
      count,
      totalUsd,
      height: totalUsd > 0 && max > 0 ? Math.sqrt(totalUsd / max) : 0,
      parts,
      bidIds: w.bidIds,
    }
  })
}

/** The three marks under the bars: the first week, the middle one and this week. */
export function pulseBreakdownWeekAxis(weeks: ReadonlyArray<{ weekStart: string }>): string[] {
  if (weeks.length === 0) return []
  const first = weeks[0]
  const middle = weeks[Math.floor((weeks.length - 1) / 2)]
  if (!first || !middle || weeks.length < 3) return [PULSE_BREAKDOWN_THIS_WEEK]
  return [formatWorkDateYmdMonthDayShort(first.weekStart), formatWorkDateYmdMonthDayShort(middle.weekStart), PULSE_BREAKDOWN_THIS_WEEK]
}

export const PULSE_BREAKDOWN_ADDRESS_LINE = 'This breakdown has its own address, so it can be kept or sent.'
export const PULSE_BREAKDOWN_COPY_LINK = 'Copy the link'
export const PULSE_BREAKDOWN_LINK_COPIED = 'Link copied. It opens this breakdown on the Bid Board.'
/** What the person reads when the browser refuses the clipboard: the link itself, to copy by hand. */
export const pulseBreakdownLinkByHand = (url: string): string => `Copy this link: ${url}`
