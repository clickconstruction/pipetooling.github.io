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
