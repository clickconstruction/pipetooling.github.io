import { buildPulseStats, formatPulseMoney, pulseLast4StartYmd, pulseSentInDays, type PulseStatBid } from '../bids/estimatingPulse'
import type { HeadlineAverages } from '../bridge/headline'
import { hoursOfWords, type TeamWeek } from '../people/utilization'
import { ymdAddDays } from '../../utils/dateUtils'
import { MY_NUMBERS_READ_WORDS, type MyNumberReading } from './myNumbersRead'

/**
 * My numbers (punch list #506): the readings set against an earlier span, each from the figure its page works out.
 * `myNumbersRead.ts` turns a reading into a tile's two lines. This file turns a page's own kernel's answer into a
 * reading, so the tile and its page count the same thing. Pure: `myNumbersSpansIo.ts` makes the reads.
 */

export const MY_NUMBERS_SPAN_WORDS = {
  /** The grey fact beside *Bids sent*: the same dollars as the Bid Board's card *Last 4 weeks*. */
  sent: (dollars: number) => `${formatPulseMoney(dollars)} sent`,
  /** The grey fact under *Field contribution* while a closed week's hours still wait. */
  waitOnApproval: (hours: number) => {
    const n = Math.round(hours)
    return n === 1 ? '1 hour waits on approval' : `${n.toLocaleString('en-US')} hours wait on approval`
  },
} as const

/** A share as a reading: a whole percent, with *7 of 9* as its fact. Nothing counted reads as no value. */
function shareReading(now: { count: number; of: number }, before: { count: number; of: number }): MyNumberReading {
  const pct = (s: { count: number; of: number }) => (s.of > 0 ? ({ kind: 'pct', pct: (s.count / s.of) * 100 } as const) : null)
  return { value: pct(now), before: pct(before), fact: now.of > 0 ? MY_NUMBERS_READ_WORDS.ofTurns(now.count, now.of) : null }
}

// ---------- Bids sent ----------

export type BidsSentStretch = { count: number; dollars: number }

/** How far back the earlier stretch sits: four weeks. */
export const BIDS_SENT_BEFORE_DAYS = 28

/**
 * *Bids sent*, now and before. Now is the Bid Board's card *Last 4 weeks*, by its own kernel: the week under way and
 * the three full weeks before it. Before is the same stretch four weeks earlier, to the same day of the week, so a
 * week under way is set against a week as far along and the tile does not read down every Monday.
 * `bids` are the bids the Bid Board lands on: people's bids in the trade the page opens on.
 */
export function bidsSentStretches(bids: readonly PulseStatBid[], currentWeekStart: string, todayYmd: string): { now: BidsSentStretch; before: BidsSentStretch } {
  const stats = buildPulseStats(bids, currentWeekStart)
  const from = ymdAddDays(pulseLast4StartYmd(currentWeekStart), -BIDS_SENT_BEFORE_DAYS)
  return {
    now: { count: stats.last4Count, dollars: stats.last4Dollars },
    before: pulseSentInDays(bids, from, ymdAddDays(todayYmd, -BIDS_SENT_BEFORE_DAYS)),
  }
}

/** *Bids sent*: the count, against the earlier stretch, with the dollars sent as its fact. */
export function bidsSentReading(stretches: { now: BidsSentStretch; before: BidsSentStretch }): MyNumberReading {
  return {
    value: { kind: 'count', count: stretches.now.count },
    before: { kind: 'count', count: stretches.before.count },
    fact: MY_NUMBERS_SPAN_WORDS.sent(stretches.now.dollars),
  }
}

// ---------- Crew in use ----------

/** A week's percent as Utilization prints it: none for a week with no hours to work. */
function weekPct(week: TeamWeek | null): { kind: 'pct'; pct: number } | null {
  return week && week.pct != null && week.availableHours > 0 ? { kind: 'pct', pct: week.pct } : null
}

/**
 * *Crew in use*: Utilization's tile *Field crew last week*, the last pay week that is over, against the one before
 * (`lastFullWeeks`). Its fact is that tile's own second line, *412 of 480 h*.
 */
export function crewInUseReading(weeks: { last: TeamWeek | null; before: TeamWeek | null }): MyNumberReading {
  const value = weekPct(weeks.last)
  return { value, before: weekPct(weeks.before), fact: value && weeks.last ? hoursOfWords(weeks.last.workedHours, weeks.last.availableHours) : null }
}

// ---------- Field contribution ----------

/**
 * *Field contribution*: the Bridge's verdict average, the last four closed pay weeks on recorded time, against the
 * four before, in the Bridge's short form. While a closed week's hours still wait on approval the Bridge's sentence
 * drops the average, so the tile says the average in grey with the hours that wait, and no direction.
 */
export function fieldContributionReading(averages: HeadlineAverages): MyNumberReading {
  const value = averages.recentUsd == null ? null : ({ kind: 'usdShort', amount: averages.recentUsd } as const)
  if (averages.waitingHours > 0) return { value, before: null, fact: MY_NUMBERS_SPAN_WORDS.waitOnApproval(averages.waitingHours) }
  return { value, before: averages.beforeUsd == null ? null : { kind: 'usdShort', amount: averages.beforeUsd }, fact: null }
}

// ---------- Milestones made, Done as planned ----------

/** *Milestones made*: the share met on time of the milestones due this quarter and decided, against last quarter's. */
export function milestonesMadeReading(thisQuarter: { hit: number; of: number }, lastQuarter: { hit: number; of: number }): MyNumberReading {
  return shareReading({ count: thisQuarter.hit, of: thisQuarter.of }, { count: lastQuarter.hit, of: lastQuarter.of })
}

/** *Done as planned*: the share done of the look-ahead marks verified this quarter, against last quarter's. */
export function doneAsPlannedReading(thisQuarter: { done: number; of: number }, lastQuarter: { done: number; of: number }): MyNumberReading {
  return shareReading({ count: thisQuarter.done, of: thisQuarter.of }, { count: lastQuarter.done, of: lastQuarter.of })
}
