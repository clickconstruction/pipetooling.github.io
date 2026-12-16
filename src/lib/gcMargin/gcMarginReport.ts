/**
 * A GC's margin report (punch list #485, step 1). The owner made two of these by hand and asked for the page as a
 * press: pick a general contractor, pick the day jobs count from, print. This file is the arithmetic and nothing
 * else: it takes a company's jobs and bids as rows and gives every figure the page draws. No read, no screen.
 *
 * What the page says, in the order the hand-made pages said it:
 *
 *   1. the bottom line, two margins. One counts each unpaid job at what it cost us, the other counts the unpaid
 *      money in full. Both are shares of what the jobs' prices add up to (the card's call 7);
 *   2. how it is reached: the profit the app shows, less the unpaid jobs, less the cost of bidding;
 *   3. the jobs, in two groups: the company is the customer, or the job names it as the GC and bills someone else;
 *   4. the unpaid jobs, each with what is unpaid and our cost;
 *   5. bidding their work, by trade and by outcome, measured where time was clocked and stretched where it was not;
 *   6. what the figures leave out, each with its size where the rows can give one;
 *   7. every job, as a ledger.
 *
 * "Profit the app shows" is the Job window's profit band: the price less sub labor and parts
 * (`buildJobProfitSummary`). The caller reads those per job; this file only adds them up.
 *
 * Money is added in whole cents, so a long ledger ends on the cent the lines add to. Pure.
 */
import { val } from '../valuesInPlace'
import { moneyWords } from '../moneyParts'

/** The margin the owner aims for, until the page's field says another (the card's call 5). */
export const MARGIN_AIM_DEFAULT_PCT = 20

/** The day jobs count from when the page opens: the owner's own line, 1 April 2026 (the card's call 2). */
export const MARGIN_FROM_DEFAULT_YMD = '2026-04-01'

export type MarginJobGroup = 'customer' | 'gc_only'

/** One job as the read hands it over. Dollars. */
export type MarginJobRow = {
  id: string
  /** The job's number as the app says it. */
  number: string
  name?: string | null
  /** The company is this job's customer, or the job names it as the GC and bills someone else. */
  group: MarginJobGroup
  /** The job's price. Null or zero: no price is entered. */
  price: number | null
  subLabor: number
  parts: number
  /** Everything paid on the job. */
  paid: number
  /** What has gone out on a bill, open or paid. */
  invoiced: number
  /** The day of the oldest bill still open. Null when no bill is open. */
  openBillOn: string | null
  /** The first day anyone clocked on the job. */
  firstWorkOn: string | null
  /** The day its first bill went out. */
  firstBillOn: string | null
  /** The day its row was made. An imported job carries the import's day. */
  createdOn: string | null
  pctComplete?: number | null
  inCollections?: boolean
  uncollectible?: boolean
  /** Our own crew's clocked hours on the job. Null or absent: not read. */
  crewHours?: number | null
  /** What those hours cost at the pay of the day. Null or absent: not read. */
  crewWages?: number | null
  /** The part of those hours on a day no pay report holds yet, costed at the person's wage today. */
  crewHoursAtTodaysWage?: number | null
  /** The part of those hours with no pay on file at all: counted as hours, costing nothing. */
  crewHoursNoPay?: number | null
}

export type MarginBidOutcome = 'won' | 'lost' | 'open'

/** One bid as the read hands it over. */
export type MarginBidRow = {
  id: string
  trade: string
  outcome: MarginBidOutcome
  /** Hours clocked on the bid. Zero when none were. */
  hours: number
  /** What those hours cost at the pay of the day. */
  wages: number
}

// ---------- When a job started ----------

/** The day the rule gives a job, and which record gave it, so a wrong one can be seen on the ledger. */
export type JobStarted = { on: string; by: 'clock' | 'bill' | 'row' }

const YMD = /^\d{4}-\d{2}-\d{2}$/

function ymdOrNull(v: string | null | undefined): string | null {
  const s = (v ?? '').slice(0, 10)
  return YMD.test(s) ? s : null
}

/**
 * The card's call 2, at its pick: the first clocked day, else the first bill's day, else the day the row was made.
 * Null when the job has none of the three.
 */
export function jobStarted(job: Pick<MarginJobRow, 'firstWorkOn' | 'firstBillOn' | 'createdOn'>): JobStarted | null {
  const clock = ymdOrNull(job.firstWorkOn)
  if (clock) return { on: clock, by: 'clock' }
  const bill = ymdOrNull(job.firstBillOn)
  if (bill) return { on: bill, by: 'bill' }
  const row = ymdOrNull(job.createdOn)
  if (row) return { on: row, by: 'row' }
  return null
}

/** What the ledger says beside a start day that did not come from the clock. */
export function startedByWords(by: JobStarted['by']): string {
  if (by === 'clock') return 'First clocked day'
  if (by === 'bill') return 'First bill, nobody clocked'
  return 'The day the job was added, no clock and no bill'
}

// ---------- The figures ----------

export type MarginLedgerLine = {
  id: string
  number: string
  name: string | null
  group: MarginJobGroup
  started: JobStarted | null
  price: number
  subLabor: number
  parts: number
  /** The price less sub labor and parts. It counts no crew wages. */
  left: number
  paid: number
  /** The price less what was paid, never under zero. */
  unpaid: number
  openBillOn: string | null
  /** Where the job stands, from its own records: paid in full, never invoiced, in collections. */
  standing: MarginStanding
  pctComplete: number | null
  crewHours: number | null
  /** What the job's crew hours cost at the pay of the day. Null when pay was not read. `left` never counts it. */
  crewWages: number | null
}

export type MarginStanding = 'uncollectible' | 'collections' | 'no_price' | 'paid_in_full' | 'never_invoiced' | 'bill_open' | 'part_invoiced'

export type MarginTotals = {
  jobs: number
  price: number
  subLabor: number
  parts: number
  cost: number
  left: number
  paid: number
  unpaid: number
  /** Our own crew's hours and wages on these jobs. Zero when they were not read: `GcMarginReport.crew` says which. */
  crewHours: number
  crewWages: number
}

export type MarginUnpaidLine = {
  id: string
  number: string
  name: string | null
  unpaid: number
  /** Our cost on the unpaid part: all of it when nothing is paid, its share when part is. */
  ourCost: number
  standing: MarginStanding
  openBillOn: string | null
  pctComplete: number | null
}

/** One way of counting the unpaid jobs, down to its margin. */
export type MarginColumn = {
  lessUnpaid: number
  left: number
  /** A share of what the prices add up to, to one decimal. Null when nothing is priced. */
  marginPct: number | null
  /** How far `left` is under what the aim would leave. Zero when it meets the aim. */
  short: number
}

/**
 * Our own crew's wages on the counted jobs (the card's call 3): clocked hours at the pay of the day, taken off
 * both margins as their own line, with the figures from before them kept beside the new ones.
 */
export type MarginCrew = {
  hours: number
  wages: number
  /** The hours on a day no pay report holds yet. They cost the person's wage today. */
  hoursAtTodaysWage: number
  /** The hours with no pay on file at all. They are counted as hours and cost nothing. */
  hoursNoPay: number
  /** The app's profit with the wages taken off, and its share of the prices. */
  left: number
  marginPct: number | null
  /** The two margins as they read before the wages were counted: the old figure. */
  before: { atCost: { left: number; marginPct: number | null }; inFull: { left: number; marginPct: number | null } }
  /** The jobs with crew hours, largest wages first. `before` is the app's profit on the job, `after` is it less the wages. */
  lines: Array<{ id: string; number: string; name: string | null; hours: number; wages: number; before: number; after: number }>
}

export type MarginBidding = {
  bids: number
  withHours: number
  hours: number
  /** The wages the clocked hours cost: a figure. */
  wages: number
  byTrade: Array<{ trade: string; bids: number; withHours: number; hours: number; wages: number }>
  byOutcome: Array<{ outcome: MarginBidOutcome; bids: number; hours: number; wages: number }>
  /** What a bid with hours cost on average. Null when no bid has hours. */
  averagePerBid: number | null
  /**
   * The stretch (the card's call 4): the average across every bid. Marked as an estimate wherever it is drawn.
   * Null when no bid has hours to stretch from, or when every bid has them and nothing is stretched.
   */
  estimate: number | null
  /** What the bottom line takes off: the estimate where there is one, else the measured wages. */
  counted: number
  countedIsEstimate: boolean
}

export type GcMarginReport = {
  fromYmd: string | null
  aimPct: number
  /** Jobs that started before the day jobs count from, and are left off. */
  before: number
  /** Jobs with no clocked day, no bill and no made day. Left off, and counted here. */
  undated: number
  customer: { lines: MarginLedgerLine[]; totals: MarginTotals }
  gcOnly: { lines: MarginLedgerLine[]; totals: MarginTotals }
  all: MarginTotals
  /** The profit the app shows as a share of the prices. */
  appMarginPct: number | null
  unpaid: { lines: MarginUnpaidLine[]; unpaid: number; ourCost: number; nothingPaid: number }
  /** Null: pay was not read, and neither margin counts our crew's wages. */
  crew: MarginCrew | null
  /** Null: the cost of bidding was not read, and the bottom line says so. */
  bidding: MarginBidding | null
  atCost: MarginColumn
  inFull: MarginColumn
  /** The same two columns counting only the measured bidding wages. Null unless an estimate is in the bottom line. */
  measuredOnly: { wages: number; atCost: { left: number; marginPct: number | null }; inFull: { left: number; marginPct: number | null } } | null
  /** What the aim would leave of the prices. */
  aimLeaves: number
  leftOut: MarginLeftOut
}

export type MarginLeftOut = {
  /** Crew hours on the counted jobs. Null when they were not read. */
  crewHours: number | null
  /** What those hours cost. Null when pay was not read. The bottom line never counts it. */
  crewWages: number | null
  /** Jobs with a price and no cost entered: they lift the margin. */
  noCost: { jobs: number; price: number }
  /** Jobs with a cost and no price entered: they sink it. */
  noPrice: { jobs: number; cost: number }
  /** The app's profit and margin with both of those groups left off. Null when neither group has a job. */
  without: { left: number; marginPct: number | null } | null
  /** Jobs that cost more than their price, largest loss first. */
  lost: Array<{ id: string; number: string; loss: number }>
  /** The part of the unpaid money that has never gone out on a bill. */
  neverInvoiced: number
}

const cents = (n: number | null | undefined): number => Math.round((Number(n) || 0) * 100)
const dollars = (c: number): number => c / 100

/** A share to one decimal: 19000 of 100000 is 19.0. Null when there is nothing to take a share of. */
export function marginPct(left: number, of: number): number | null {
  if (!(of > 0)) return null
  return Math.round((left / of) * 1000) / 10
}

/** A percent as the page says it: one decimal, always. */
export function pctWords(pct: number | null): string {
  return pct == null ? 'no margin yet' : `${pct.toFixed(1)}%`
}

function standingOf(job: MarginJobRow, priceC: number, unpaidC: number): MarginStanding {
  if (job.uncollectible) return 'uncollectible'
  if (job.inCollections) return 'collections'
  if (priceC <= 0) return 'no_price'
  if (unpaidC <= 0) return 'paid_in_full'
  if (cents(job.invoiced) <= 0) return 'never_invoiced'
  if (job.openBillOn) return 'bill_open'
  return 'part_invoiced'
}

function emptyTotals(): MarginTotals {
  return { jobs: 0, price: 0, subLabor: 0, parts: 0, cost: 0, left: 0, paid: 0, unpaid: 0, crewHours: 0, crewWages: 0 }
}

function totalsOf(lines: ReadonlyArray<MarginLedgerLine>): MarginTotals {
  const t = { jobs: lines.length, price: 0, subLabor: 0, parts: 0, left: 0, paid: 0, unpaid: 0, crewHours: 0, crewWages: 0 }
  for (const l of lines) {
    t.price += cents(l.price)
    t.subLabor += cents(l.subLabor)
    t.parts += cents(l.parts)
    t.left += cents(l.left)
    t.paid += cents(l.paid)
    t.unpaid += cents(l.unpaid)
    t.crewHours += cents(l.crewHours)
    t.crewWages += cents(l.crewWages)
  }
  return {
    jobs: t.jobs,
    price: dollars(t.price),
    subLabor: dollars(t.subLabor),
    parts: dollars(t.parts),
    cost: dollars(t.subLabor + t.parts),
    left: dollars(t.left),
    paid: dollars(t.paid),
    unpaid: dollars(t.unpaid),
    crewHours: dollars(t.crewHours),
    crewWages: dollars(t.crewWages),
  }
}

function addTotals(a: MarginTotals, b: MarginTotals): MarginTotals {
  const out = emptyTotals()
  for (const k of Object.keys(out) as Array<keyof MarginTotals>) out[k] = k === 'jobs' ? a.jobs + b.jobs : dollars(cents(a[k]) + cents(b[k]))
  return out
}

const OUTCOME_ORDER: MarginBidOutcome[] = ['won', 'lost', 'open']

/** The bids as the page's two small tables, with the measured wages and the stretch. Null in, null out. */
export function marginBidding(bids: ReadonlyArray<MarginBidRow> | null | undefined): MarginBidding | null {
  if (!bids) return null
  const byTrade = new Map<string, { trade: string; bids: number; withHours: number; hoursC: number; wagesC: number }>()
  const byOutcome = new Map<MarginBidOutcome, { outcome: MarginBidOutcome; bids: number; hoursC: number; wagesC: number }>()
  let withHours = 0
  let hoursC = 0
  let wagesC = 0
  for (const b of bids) {
    const h = cents(b.hours)
    const w = h > 0 ? cents(b.wages) : 0
    const trade = (b.trade ?? '').trim() || 'No trade set'
    const t = byTrade.get(trade) ?? { trade, bids: 0, withHours: 0, hoursC: 0, wagesC: 0 }
    t.bids += 1
    t.hoursC += h
    t.wagesC += w
    if (h > 0) t.withHours += 1
    byTrade.set(trade, t)
    const o = byOutcome.get(b.outcome) ?? { outcome: b.outcome, bids: 0, hoursC: 0, wagesC: 0 }
    o.bids += 1
    o.hoursC += h
    o.wagesC += w
    byOutcome.set(b.outcome, o)
    if (h > 0) withHours += 1
    hoursC += h
    wagesC += w
  }
  const averageC = withHours > 0 ? Math.round(wagesC / withHours) : null
  // Stretched from the unrounded average, so 8 bids at $2,000.00 across 20 reads $5,000.00 and not a cent off.
  const estimateC = withHours > 0 && withHours < bids.length ? Math.round((wagesC / withHours) * bids.length) : null
  return {
    bids: bids.length,
    withHours,
    hours: dollars(hoursC),
    wages: dollars(wagesC),
    byTrade: [...byTrade.values()].sort((a, b) => b.bids - a.bids || a.trade.localeCompare(b.trade)).map((t) => ({ trade: t.trade, bids: t.bids, withHours: t.withHours, hours: dollars(t.hoursC), wages: dollars(t.wagesC) })),
    byOutcome: OUTCOME_ORDER.filter((o) => byOutcome.has(o)).map((o) => {
      const r = byOutcome.get(o)!
      return { outcome: r.outcome, bids: r.bids, hours: dollars(r.hoursC), wages: dollars(r.wagesC) }
    }),
    averagePerBid: averageC == null ? null : dollars(averageC),
    estimate: estimateC == null ? null : dollars(estimateC),
    counted: dollars(estimateC ?? wagesC),
    countedIsEstimate: estimateC != null,
  }
}

export type GcMarginInput = {
  jobs: ReadonlyArray<MarginJobRow>
  /** Null or absent: the cost of bidding was not read. */
  bids?: ReadonlyArray<MarginBidRow> | null
  /** Jobs that started on or after this day count. Null: every job counts. */
  fromYmd?: string | null
  /** The margin aimed for, in percent. */
  aimPct?: number | null
}

export function buildGcMarginReport(input: GcMarginInput): GcMarginReport {
  const fromYmd = ymdOrNull(input.fromYmd)
  const aimPct = input.aimPct != null && Number.isFinite(input.aimPct) && input.aimPct >= 0 ? input.aimPct : MARGIN_AIM_DEFAULT_PCT
  let before = 0
  let undated = 0
  const lines: MarginLedgerLine[] = []
  const unpaidLines: MarginUnpaidLine[] = []
  let unpaidCostC = 0
  let nothingPaid = 0
  let neverInvoicedC = 0
  let crewHoursC: number | null = null
  let crewWagesC: number | null = null
  let crewTodayC = 0
  let crewNoPayC = 0
  const crewLines: Array<{ id: string; number: string; name: string | null; hoursC: number; wagesC: number; leftC: number }> = []
  const noCost = { jobs: 0, priceC: 0, leftC: 0 }
  const noPrice = { jobs: 0, costC: 0, leftC: 0 }
  const lost: Array<{ id: string; number: string; lossC: number }> = []

  for (const job of input.jobs) {
    const started = jobStarted(job)
    if (!started) {
      undated += 1
      continue
    }
    if (fromYmd && started.on < fromYmd) {
      before += 1
      continue
    }
    const priceC = Math.max(0, cents(job.price))
    const subC = cents(job.subLabor)
    const partsC = cents(job.parts)
    const costC = subC + partsC
    const leftC = priceC - costC
    const paidC = cents(job.paid)
    const unpaidC = Math.max(0, priceC - paidC)
    const standing = standingOf(job, priceC, unpaidC)
    const name = (job.name ?? '').trim() || null
    const pctComplete = job.pctComplete != null && Number.isFinite(job.pctComplete) ? job.pctComplete : null
    lines.push({
      id: job.id,
      number: job.number,
      name,
      group: job.group,
      started,
      price: dollars(priceC),
      subLabor: dollars(subC),
      parts: dollars(partsC),
      left: dollars(leftC),
      paid: dollars(paidC),
      unpaid: dollars(unpaidC),
      openBillOn: ymdOrNull(job.openBillOn),
      standing,
      pctComplete,
      crewHours: job.crewHours ?? null,
      crewWages: job.crewWages ?? null,
    })
    if (job.crewWages != null) {
      crewTodayC += cents(job.crewHoursAtTodaysWage)
      crewNoPayC += cents(job.crewHoursNoPay)
      if (cents(job.crewHours) > 0 || cents(job.crewWages) > 0) crewLines.push({ id: job.id, number: job.number, name, hoursC: cents(job.crewHours), wagesC: cents(job.crewWages), leftC })
    }
    if (unpaidC > 0) {
      // All of our cost when nothing is paid, its share when part is: a job half paid has half its cost still out.
      const ourCostC = Math.round((costC * unpaidC) / priceC)
      unpaidCostC += ourCostC
      if (paidC <= 0) nothingPaid += 1
      neverInvoicedC += Math.min(unpaidC, Math.max(0, priceC - cents(job.invoiced)))
      unpaidLines.push({ id: job.id, number: job.number, name, unpaid: dollars(unpaidC), ourCost: dollars(ourCostC), standing, openBillOn: ymdOrNull(job.openBillOn), pctComplete })
    }
    if (job.crewHours != null) crewHoursC = (crewHoursC ?? 0) + cents(job.crewHours)
    if (job.crewWages != null) crewWagesC = (crewWagesC ?? 0) + cents(job.crewWages)
    if (priceC > 0 && costC === 0) {
      noCost.jobs += 1
      noCost.priceC += priceC
      noCost.leftC += leftC
    }
    if (priceC <= 0 && costC > 0) {
      noPrice.jobs += 1
      noPrice.costC += costC
      noPrice.leftC += leftC
    }
    if (priceC > 0 && leftC < 0) lost.push({ id: job.id, number: job.number, lossC: -leftC })
  }

  const byPrice = (a: MarginLedgerLine, b: MarginLedgerLine) => b.price - a.price || a.number.localeCompare(b.number)
  const customerLines = lines.filter((l) => l.group === 'customer').sort(byPrice)
  const gcOnlyLines = lines.filter((l) => l.group === 'gc_only').sort(byPrice)
  const customer = { lines: customerLines, totals: totalsOf(customerLines) }
  const gcOnly = { lines: gcOnlyLines, totals: totalsOf(gcOnlyLines) }
  const all = addTotals(customer.totals, gcOnly.totals)

  const bidding = marginBidding(input.bids)
  const profitC = cents(all.left)
  const priceTotalC = cents(all.price)
  const unpaidC = cents(all.unpaid)
  const aimLeavesC = Math.round((priceTotalC * aimPct) / 100)
  // Our crew's wages come off both columns whole, on their own line. The unpaid line keeps counting a job's
  // sub labor and parts alone, so no wage is counted twice.
  const crewC = crewWagesC ?? 0
  const column = (lessUnpaidC: number, biddingC: number): MarginColumn => {
    const leftC = profitC - crewC - lessUnpaidC - biddingC
    return { lessUnpaid: dollars(lessUnpaidC), left: dollars(leftC), marginPct: marginPct(leftC, priceTotalC), short: dollars(Math.max(0, aimLeavesC - leftC)) }
  }
  const biddingC = bidding ? cents(bidding.counted) : 0
  const atCost = column(unpaidCostC, biddingC)
  const inFull = column(unpaidC, biddingC)
  const measuredC = bidding ? cents(bidding.wages) : 0
  const measuredOnly =
    bidding && bidding.countedIsEstimate
      ? {
          wages: bidding.wages,
          atCost: { left: dollars(profitC - crewC - unpaidCostC - measuredC), marginPct: marginPct(profitC - crewC - unpaidCostC - measuredC, priceTotalC) },
          inFull: { left: dollars(profitC - crewC - unpaidC - measuredC), marginPct: marginPct(profitC - crewC - unpaidC - measuredC, priceTotalC) },
        }
      : null
  const crew: MarginCrew | null =
    crewWagesC == null
      ? null
      : {
          hours: dollars(crewHoursC ?? 0),
          wages: dollars(crewWagesC),
          hoursAtTodaysWage: dollars(crewTodayC),
          hoursNoPay: dollars(crewNoPayC),
          left: dollars(profitC - crewC),
          marginPct: marginPct(profitC - crewC, priceTotalC),
          before: {
            atCost: { left: dollars(profitC - unpaidCostC - biddingC), marginPct: marginPct(profitC - unpaidCostC - biddingC, priceTotalC) },
            inFull: { left: dollars(profitC - unpaidC - biddingC), marginPct: marginPct(profitC - unpaidC - biddingC, priceTotalC) },
          },
          lines: crewLines
            .sort((a, b) => b.wagesC - a.wagesC || b.hoursC - a.hoursC || a.number.localeCompare(b.number))
            .map((l) => ({ id: l.id, number: l.number, name: l.name, hours: dollars(l.hoursC), wages: dollars(l.wagesC), before: dollars(l.leftC), after: dollars(l.leftC - l.wagesC) })),
        }

  const withoutLeftC = profitC - noCost.leftC - noPrice.leftC
  const withoutPriceC = priceTotalC - noCost.priceC
  return {
    fromYmd,
    aimPct,
    before,
    undated,
    customer,
    gcOnly,
    all,
    appMarginPct: marginPct(profitC, priceTotalC),
    unpaid: {
      lines: unpaidLines.sort((a, b) => b.unpaid - a.unpaid || a.number.localeCompare(b.number)),
      unpaid: dollars(unpaidC),
      ourCost: dollars(unpaidCostC),
      nothingPaid,
    },
    crew,
    bidding,
    atCost,
    inFull,
    measuredOnly,
    aimLeaves: dollars(aimLeavesC),
    leftOut: {
      crewHours: crewHoursC == null ? null : dollars(crewHoursC),
      crewWages: crewWagesC == null ? null : dollars(crewWagesC),
      noCost: { jobs: noCost.jobs, price: dollars(noCost.priceC) },
      noPrice: { jobs: noPrice.jobs, cost: dollars(noPrice.costC) },
      without: noCost.jobs + noPrice.jobs > 0 ? { left: dollars(withoutLeftC), marginPct: marginPct(withoutLeftC, withoutPriceC) } : null,
      lost: lost.sort((a, b) => b.lossC - a.lossC || a.number.localeCompare(b.number)).map((l) => ({ id: l.id, number: l.number, loss: dollars(l.lossC) })),
      neverInvoiced: dollars(neverInvoicedC),
    },
  }
}

// ---------- The words ----------

/** A count with its noun: 1 job, 5 jobs. */
export function jobsWords(n: number): string {
  return `${n} ${n === 1 ? 'job' : 'jobs'}`
}

/**
 * What the jobs short a cost or a price do to the margin, said of one job as *It* and of more as
 * *They* (run 23, finding 901: one job read *They sink the margin.*).
 */
export function leftOutPullWords(jobs: number, pull: 'lift' | 'sink'): string {
  return jobs === 1 ? `It ${pull}s the margin.` : `They ${pull} the margin.`
}

/**
 * What *Without those jobs* says in the margin's place when no job with a price is left once the
 * short ones are set aside, so there is nothing to take a share of. A dash stood there inside the
 * sentence (finding 901). The words are `marginLeadWords`' own for the same case.
 */
export const NO_MARGIN_WITHOUT_WORDS = 'No job is left with a price, so there is no margin to show.'

/**
 * The bottom line as one sentence, each figure marked so the page draws it apart (`ValueSentence`).
 * With no job unpaid the two margins are one, and the sentence says one.
 */
export function marginLeadWords(report: GcMarginReport): string {
  if (report.all.jobs === 0) return 'No job counts yet.'
  if (report.atCost.marginPct == null || report.inFull.marginPct == null) return 'No job that counts has a price yet, so there is no margin to show.'
  const aim = `${val('aim', `${trimPct(report.aimPct)}%`)} we aim for`
  const a = report.atCost.marginPct
  const b = report.inFull.marginPct
  if (report.unpaid.lines.length === 0) {
    return `Our margin on this GC's work is ${val('pct', pctWords(a))}. Nothing is unpaid. ${a >= report.aimPct ? `It meets the ${aim}.` : `It is under the ${aim}.`}`
  }
  const first = `Our margin on this GC's work is ${val('pct', pctWords(a))}, or ${val('pct', pctWords(b))} if the unpaid money is counted in full.`
  if (a >= report.aimPct && b >= report.aimPct) return `${first} Both meet the ${aim}.`
  if (a < report.aimPct && b < report.aimPct) return `${first} Both are under the ${aim}.`
  return `${first} The first meets the ${aim}. The second is under it.`
}

/** 20 reads 20 and 17.5 reads 17.5: an aim is said as it was typed. */
export function trimPct(pct: number): string {
  return String(Math.round(pct * 10) / 10)
}

/**
 * What the aim tile says under its figure: how far the two margins are from it. The amounts are the app's plain
 * money words, with their dollar sign (finding 1074: the screen handed in a formatter that writes none, and the tile
 * read *short by 200.00*). A caller with its own way of writing an amount may still hand one in.
 */
export function aimShortWords(report: GcMarginReport, money: (n: number) => string = moneyWords): string {
  const lo = Math.min(report.atCost.short, report.inFull.short)
  const hi = Math.max(report.atCost.short, report.inFull.short)
  if (hi <= 0) return 'Both margins meet it'
  if (lo <= 0) return `One margin meets it. The other is short by ${val('money', money(hi))}`
  if (lo === hi) return `We are short by ${val('money', money(hi))}`
  return `We are short by ${val('money', money(lo))} to ${val('money', money(hi))}`
}

/** What the page's small print says the bottom line does not count. */
export function marginNotCountedWords(report: GcMarginReport): string {
  if (report.crew) return report.bidding ? '' : 'Neither figure counts the cost of bidding their work.'
  if (!report.bidding) return "Neither figure counts our own crew's wages on the jobs or the cost of bidding their work."
  return "Neither figure counts our own crew's wages on the jobs."
}

/**
 * The old figure under the bottom line (the card's call 3): what the margins read before our crew's wages were
 * counted, each marked so the page draws it apart. Empty when pay was not read or nothing is priced.
 */
export function marginBeforeCrewWords(report: GcMarginReport): string {
  const c = report.crew
  if (!c || c.before.atCost.marginPct == null || c.before.inFull.marginPct == null) return ''
  if (report.unpaid.lines.length === 0) return `It counts our crew's wages on the jobs. Before the wages were counted it read ${val('pct', pctWords(c.before.atCost.marginPct))}.`
  return `Both count our crew's wages on the jobs. Before the wages were counted they read ${val('pct', pctWords(c.before.atCost.marginPct))} and ${val('pct', pctWords(c.before.inFull.marginPct))}.`
}

/** A count of hours as the page says it: one decimal, always. */
export function hoursWords(hours: number): string {
  return hours.toFixed(1)
}

/**
 * What the crew's line says of the hours no pay report holds, one sentence a fact. Empty when every hour is on a
 * pay report. An hour with no pay on file is counted as an hour and costs nothing, and the page says how many.
 */
export function crewPayGapWords(crew: Pick<MarginCrew, 'hoursAtTodaysWage' | 'hoursNoPay'>): string {
  const out: string[] = []
  if (crew.hoursAtTodaysWage > 0) out.push(`${val('hours', hoursWords(crew.hoursAtTodaysWage))} of the hours are on no pay report yet and cost the person's wage today.`)
  if (crew.hoursNoPay > 0) out.push(`${val('hours', hoursWords(crew.hoursNoPay))} of the hours have no pay on file. They are counted as hours and cost nothing here.`)
  return out.join(' ')
}

/** Where a job stands, in the ledger's last column. `day` says a day the way the page says days. */
export function standingWords(line: Pick<MarginLedgerLine, 'standing' | 'openBillOn' | 'pctComplete'>, day: (ymd: string) => string): string {
  const done = line.pctComplete != null && line.pctComplete > 0 ? `, ${Math.round(line.pctComplete)}% complete` : ''
  switch (line.standing) {
    case 'uncollectible':
      return 'Marked uncollectible'
    case 'collections':
      return 'In collections'
    case 'no_price':
      return 'No price entered'
    case 'paid_in_full':
      return 'Paid in full'
    case 'never_invoiced':
      return `Never invoiced${done}`
    case 'bill_open':
      return line.openBillOn ? `Bill open since ${day(line.openBillOn)}` : 'Bill open'
    case 'part_invoiced':
      return `Part of the price is not on a bill${done}`
  }
}

/** A bid outcome as the page's table says it. */
export function outcomeWords(outcome: MarginBidOutcome): string {
  if (outcome === 'won') return 'Won or started'
  if (outcome === 'lost') return 'Lost'
  return 'No outcome recorded'
}

/** The line over the unpaid deduction: how many jobs, and whether any of them is part paid. */
export function unpaidRowWords(report: GcMarginReport): string {
  const n = report.unpaid.lines.length
  if (n === 0) return 'No job has money unpaid'
  if (report.unpaid.nothingPaid === n) return n === 1 ? 'One job with nothing paid' : `${n} jobs with nothing paid`
  return n === 1 ? 'One job with money unpaid' : `${n} jobs with money unpaid`
}
