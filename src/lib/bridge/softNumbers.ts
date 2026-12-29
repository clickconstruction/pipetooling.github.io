import { BID_SIZES, type BidSent, type BidWins } from './bidWins'
import type { VectorSession } from './vectors'
import { jobPage } from './callDive'
import { buildReadingGaps, type ReadingGap, type ReadingGapKey, type ReadingGapsInput } from './readingGaps'

/**
 * Soft numbers (v2.6840, punch list #303, PR 2): the one list of what makes the Bridge's reading
 * unsure, each row saying what it moves and ending in its door. It stands in for four of the
 * page's five lists of things to do: *Fix the reading*, the piles in the Decision card's one
 * line, and the rows of *This week* that were about accuracy. The fifth, the moves on the link's
 * desk, is the call card on the first screen.
 *
 * Use the existing gaps, with transparent estimates when comparable work is available.
 * These are amounts to review, never additions to the books or the forecast.
 */

export type SoftNumber = {
  key: ReadingGapKey
  impact?: { usd: number; basis: string; estimated: boolean } | null
  records?: Array<{ label: string; to: string }>
  /** What is soft: "93 hours wait on approval". */
  name: string
  /** What it moves, in one or two sentences. */
  moves: string
  door: { to: string; label: string } | null
}

const shortK = (n: number): string => `${n < 0 ? '−' : ''}$${Math.abs(n) >= 100_000 ? `${(Math.abs(n) / 1000).toFixed(0)}k` : Math.abs(n) >= 1000 ? `${(Math.abs(n) / 1000).toFixed(1)}k` : `${Math.round(Math.abs(n))}`}`
const count = (n: number): string => Math.round(n).toLocaleString('en-US')
const plural = (c: number, one: string, many: string): string => (c === 1 ? one : many)

function words(gap: ReadingGap, input: ReadingGapsInput): { name: string; moves: string } {
  switch (gap.key) {
    case 'unapproved': {
      const h = Math.round(input.pendingClosedHours)
      const r = input.headlineRecordedUsd
      const a = input.headlineApprovedUsd
      return {
        name: `${count(h)} ${plural(h, 'hour waits', 'hours wait')} on approval`,
        moves: r != null && a != null ? `This week’s field contribution is ${shortK(r)} on recorded hours and ${shortK(a)} on approved hours.` : 'Review the hours before relying on payroll or field contribution.',
      }
    }
    case 'cash_drift': {
      const bank = input.bankUsd ?? 0
      const typed = input.typedRolledUsd ?? 0
      return {
        name: `${shortK(Math.abs(typed - bank))} difference between cash balances`,
        moves: `The figure typed ${input.typedLabel ?? 'earlier'} would read ${shortK(typed)} today. The bank says ${shortK(bank)}. Check the bank entries before using the history.`,
      }
    }
    case 'cash_typed': {
      const age = Math.max(0, Math.round(input.typedDaysAgo ?? 0))
      return {
        name: `Cash was typed ${input.typedLabel ?? 'earlier'}`,
        moves: age > 0 ? `The bank could not be read. The typed figure was rolled ${age} ${plural(age, 'day', 'days')} through the bank flows.` : 'The bank could not be read, so the typed figure stands.',
      }
    }
    case 'assumed_half':
      return {
        name: `${count(input.assumedHalfJobs)} ${plural(input.assumedHalfJobs, 'job', 'jobs')} worked with no percent complete`,
        // With nothing earned on them in the window the dollars are left out: "$0 of earned rests on a guess" says nothing.
        moves: `${input.assumedHalfEarnedUsd >= 1 ? `${shortK(input.assumedHalfEarnedUsd)} of earned` : 'What they earned'} rests on a guess of half done. Set the percent and the number firms up.`,
      }
    case 'no_contract': {
      const jobs = input.noContractJobs
      const labels = jobs.slice(0, 4).map((j) => j.label)
      const more = jobs.length - labels.length
      return {
        name: `${count(jobs.length)} worked ${plural(jobs.length, 'job', 'jobs')} with no price`,
        moves: `Their hours earn $0 until a price is on the job. ${jobs.length === 1 ? 'It is' : 'They are'} ${labels.join(', ')}${more > 0 ? ` and ${more} more` : ''}.`,
      }
    }
    case 'transfers': {
      const c = input.unattributedNoncard ?? 0
      return {
        name: `${count(c)} bank ${plural(c, 'transfer', 'transfers')} not sorted`,
        moves: `Check which transfers belong to jobs or overhead. The daily overhead estimate is ${shortK(input.overheadPerDayUsd)}.`,
      }
    }
    case 'card': {
      const c = input.unlinkedCard ?? 0
      return { name: `${count(c)} card ${plural(c, 'purchase', 'purchases')} not sorted`, moves: 'Job parts sit on the bank and not on a job. Job costs read low.' }
    }
    case 'bids_no_value':
      return { name: `${count(input.bidsNoValue)} ${plural(input.bidsNoValue, 'bid', 'bids')} sent with no value`, moves: 'They count as $0 sent. Put the bid value on each.' }
  }
}

export type ReviewContext = {
  sessions: readonly VectorSession[]
  rates: ReadonlyMap<string, number>
  bids: ReturnType<typeof reviewBids>
  wins: Pick<BidWins, 'thin' | 'sizes'> | null
  start: string
  end: string
}

/** Match Market's exclusions and fallback to the job price on a win. */
export function reviewBids(bids: readonly BidSent[], start: string, end: string) {
  return bids.filter((b) => !b.leftOut && b.sentYmd >= start && b.sentYmd <= end).map((b) => {
    const won = b.outcome === 'won' || b.outcome === 'started_or_complete'
    const usd = b.usd > 0 ? b.usd : won ? b.jobUsd ?? 0 : 0
    return { ...b, won, usd }
  })
}

/** Compare recorded hours on unpriced jobs with priced field work in the same window.
 * Bid estimates weight open work by the historical win rate for the median size. Neither estimate is an expected receipt. */
export function buildSoftNumbers(input: ReadingGapsInput, context?: ReviewContext): SoftNumber[] {
  const hours = new Map<string, number>()
  const bids = context?.bids ?? []
  let pricedHours = 0
  let earned = 0
  if (context) {
    for (const s of context.sessions) {
      if (!s.jobId || s.officeJob || s.onBid || !(s.approved || s.pending) || s.hours <= 0 || s.workDate < context.start || s.workDate > context.end) continue
      hours.set(s.jobId, (hours.get(s.jobId) ?? 0) + s.hours)
      const rate = context.rates.get(s.jobId)
      if (rate && rate > 0) {
        pricedHours += s.hours
        earned += s.hours * rate
      }
    }
  }
  const jobs = [...input.noContractJobs].sort((a, b) => (hours.get(b.id) ?? 0) - (hours.get(a.id) ?? 0))
  const basis = {
    unapproved: 'This pay week’s field contribution gap',
    assumed_half: 'Earnings based on 50% completion',
    cash_drift: 'Bank and ledger difference today',
  }
  return buildReadingGaps(input).map((g): SoftNumber => {
    let impact: SoftNumber['impact'] = null
    let records: SoftNumber['records']
    if (g.movesUsd != null && (g.key === 'unapproved' || g.key === 'cash_drift' || g.key === 'assumed_half')) {
      if (g.movesUsd > 0 || g.key === 'unapproved') impact = { usd: g.movesUsd, basis: basis[g.key], estimated: g.key === 'assumed_half' }
    }
    if (g.key === 'no_contract') {
      records = jobs.map((j) => ({ label: j.label, to: jobPage(j.id) }))
      const unpriced = jobs.reduce((sum, j) => sum + (hours.get(j.id) ?? 0), 0)
      if (pricedHours > 0 && unpriced > 0) {
        const rate = earned / pricedHours
        impact = { usd: unpriced * rate, estimated: true, basis: `${unpriced.toFixed(1)}h at ${shortK(rate)}/h on priced jobs · last 8 weeks` }
      }
    }
    if (g.key === 'bids_no_value') {
      const missing = bids.filter((b) => b.usd <= 0).sort((a, b) => Number(b.won) - Number(a.won) || Number(a.outcome === 'lost') - Number(b.outcome === 'lost'))
      records = missing.flatMap((b) => b.id ? [{ label: b.name || 'Bid sent ' + b.sentYmd, to: '/bids?tab=bid-board&bidId=' + encodeURIComponent(b.id) }] : [])
      const priced = bids.map((b) => b.usd).filter((x) => x > 0).sort((a, b) => a - b)
      if (priced.length >= 3 && missing.length) {
        const median = (priced[Math.floor(priced.length / 2)]! + priced[Math.floor((priced.length - 1) / 2)]!) / 2
        const won = missing.filter((b) => b.won).length
        const open = missing.filter((b) => !b.won && b.outcome !== 'lost').length
        const size = BID_SIZES.findIndex((s) => median < s.underUsd)
        const rate = context?.wins && !context.wins.thin ? context.wins.sizes[size]?.usedRate : null
        if (open === 0 || rate != null) {
          const usd = median * (won + open * (rate ?? 0))
          const weight = open ? ` + ${open} open at ${((rate ?? 0) * 100).toFixed(1)}%` : ''
          impact = { usd, estimated: true, basis: `Potential sales · ${shortK(median)} median over 8 weeks × (${won} won${weight})` }
        }
      }
    }
    return { key: g.key, ...words(g, input), door: g.door, impact, records }
  }).sort((a, b) => (b.impact?.usd ?? -1) - (a.impact?.usd ?? -1))
}
