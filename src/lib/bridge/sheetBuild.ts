/**
 * The Monday email from the page's reads (v2.5881, redrawn in v2.6888): one pure function from everything the Bridge
 * loads to the mail `bridge-weekly-sheet` builds on Monday morning. Since v2.6888 (punch list #303, PR 5) that mail is
 * the page's first screen: the tiles, the two balances, the strip of pipe and the card What to do now, built by the
 * page's own kernels in the page's order, so the mail and the page read one implementation. Since punch list #334 it reads no
 * call: the card is today's reading, as on the page. `loadMondaySheetReads` (`sheetReads.ts`) makes
 * the reads with a client passed in. The page builds the same chain in its own memos, where a pressed step or a moved
 * dial changes it, and shares the receipts, the bills and the Collect desk below. Pure: no React, no Supabase.
 */
import { ymdAddDays } from '../../utils/dateUtils'
import type { DashboardFinancials } from '../dashboardFinancialsLoad'
import { billedExpectedPayModel } from '../jobs/billedExpectedPay'
import { formatPayWeekLabel, payWeekContaining } from '../payWeekAnchor'
import { BRIDGE_DAYS_AHEAD, BRIDGE_DAYS_BACK, type BridgeData } from './loadBridgeData'
import type { BridgeVectorInputs } from './loadBridgeVectors'
import type { VectorDaysInputs } from './loadVectorDays'
import type { MercuryCash } from './mercuryCash'
import { buildBuildPace, type BuildPaceInput } from './buildPace'
import { billStageInput, buildBillPile, type BillPileJob } from './billPile'
import { buildDemand, type DemandInput } from './demandPace'
import { buildCashAccounts } from './cashAccounts'
import type { CollectDeskReads } from './collect/loadCollectDesk'
import { collectBillsFromAr } from './collect/collectBills'
import { buildCollectPile, type CollectPile } from './collect/collectPile'
import { buildCollectPayers, type CollectPayerCut } from './collect/collectPayers'
import { collectReceiptFor } from './collect/collectReceipt'
import { cashTodayFromAsOf } from './netPosition'
import { buildCashForecast, scheduleReceipt, upcomingFridays, type CashEvent } from './cashForecast'
import { lateWithinDays, type ReceiptBasis } from './cashConfidence'
import { buildHeadline, type Headline } from './headline'
import { buildVectorGrid, vectorRangeFor } from './vectorDays'
import { fieldPaceByHours } from './fieldPace'
import { buildStageFlow, withFieldPaces, type StageFlowInput } from './stageFlow'
import { marketPaceIsWorth, todayPace } from './dial'
import { buildBidWins, buildMarketWorth, marketWorthInput, type BidSent } from './bidWins'
import { buildEstimateWins, type EstimateSent } from './estimateWins'
import { leftOutWords, type LeftOutRule } from './leftOut'
import { buildFlowStrip } from './flowStrip'
import { WEEK_CASH_MAY_LEAD, buildWeekCall } from './weekCall'
import { accrualLine, burnPerDay, cashLine, runwayFoot } from './moneyCard'
import type { WeekMail } from './weekMail'
import { arInKindLine } from '../dashboardFinancials'

/** Everything the mail reads, as the page loads it; a read that failed is null and named in `gaps`. */
export type MondaySheetReads = {
  data: BridgeData
  fin: DashboardFinancials | null
  bank: MercuryCash | null
  vectorInputs: BridgeVectorInputs | null
  weeksInputs: VectorDaysInputs | null
  buildInputs: BuildPaceInput | null
  billJobs: BillPileJob[] | null
  demandInputs: DemandInput | null
  collectReads: CollectDeskReads | null
  /** Every bid ever sent, for the bids' won rates (`loadBidWins.ts`, punch list #318); absent or null when not read. */
  bidsSent?: BidSent[] | null
  /** Every estimate ever sent, for the estimates' won rate (`loadEstimateWins.ts`); absent or null when not read. */
  estimatesSent?: EstimateSent[] | null
  /** What the Bridge leaves out, as the reads took it (`leftOut.ts`, punch list #334); absent or empty when nothing is. */
  leftOut?: ReadonlyArray<LeftOutRule>
  /** What could not be read, in plain words for the mail's last line; empty when everything came back. */
  gaps: string[]
}

/** What the mail takes besides the reads; the weekly send reads each from the database as the page does. */
export type WeekMailOptions = {
  /** The accounts the owner left out of cash on hand (`bridge_cash_accounts_out_v1`); none when absent. */
  accountsOut?: ReadonlyArray<string>
  /** Each account's name in Mercury, by its id, for the sentence that says what is left out. */
  bankNames?: ReadonlyMap<string, string>
}

/** "Oct 24", from a company-calendar day. */
export const md = (ymd: string): string => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
/** A bill with no pay history at all is expected this many days out. */
export const DEFAULT_PAY_DAYS = 45

const addDays = (ymd: string, days: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export type Receipt = CashEvent & { source: string; basis: ReceiptBasis }
export type Doubtful = { label: string; usd: number; daysLate: number }
export type CollectDeskState = { pile: CollectPile; cut: CollectPayerCut }

/** The Collect desk (punch list #177): the pile by each payer's own pace, once its three reads are in. */
export function buildCollectDeskFrom(fin: DashboardFinancials | null, data: BridgeData, reads: CollectDeskReads | null): CollectDeskState | null {
  if (!fin || !reads) return null
  const bills = collectBillsFromAr({ ar: fin.ar.items, collections: fin.arCollections.items, sentByInvoice: reads.sentByInvoice })
  // The GC pace here rests on the GC payers in the pile, the ones we are collecting from now, not on every small GC on record.
  const gcPaceFromIds = new Set(bills.map((b) => b.payerId).filter((id): id is string => !!id && reads.gcPayerIds.has(id)))
  const pile = buildCollectPile({ bills, paySpeeds: data.paySpeeds, promisesByJob: data.promisedByJob, payAppJobIds: reads.payAppJobIds, gcPayerIds: reads.gcPayerIds, gcPaceFromIds, todayYmd: data.todayYmd })
  return { pile, cut: buildCollectPayers(pile, { touches: reads.touches }) }
}

/**
 * Receipts: each open AR item on its expected day — promise → the payer's own median → the GC pace here → the segment
 * median → the company median (since v2.6034 the model reads the pile's order) → 45 days. Recently
 * late lands within its own pace from today (v2.5219), so late invoices spread instead of piling on one day; late past
 * the doubtful line is not counted (listed with collections). Since v2.5857 a bill the Collect desk's pile has read
 * takes the pile's expected day.
 */
export function buildReceipts(input: { data: BridgeData; fin: DashboardFinancials | null; collectDesk: CollectDeskState | null }): { receipts: Receipt[]; doubtful: Doubtful[] } {
  const { data, fin, collectDesk } = input
  if (!fin) return { receipts: [], doubtful: [] }
  const out: Receipt[] = []
  const doubtful: Doubtful[] = []
  const pileByKey = collectDesk ? new Map(collectDesk.pile.bills.map((b) => [b.key, b])) : null
  for (const item of fin.ar.items) {
    if (item.amount <= 0) continue
    const promise = item.jobId && data.promisedByJob ? data.promisedByJob[item.jobId] : undefined
    const pileBill = pileByKey?.get(item.key)
    const pileRead = pileBill ? collectReceiptFor(pileBill) : null
    // item.dateYmd is already a day: read as an instant it would be midnight UTC, the evening before.
    const model = pileRead ? null : billedExpectedPayModel({ billedAtIso: null, estBillYmd: item.dateYmd, customerId: item.customerId ?? null }, data.paySpeeds, data.todayYmd, promise ?? null)
    let expectedYmd: string
    let source: string
    let basis: ReceiptBasis
    if (pileRead) {
      expectedYmd = pileRead.expectedYmd
      source = pileRead.source
      basis = pileRead.basis
    } else if (model) {
      expectedYmd = model.expectedYmd
      // The pile receipt's words (`collectReceiptFor`), so the band reads the same before and after the pile is in.
      source =
        model.source === 'promised'
          ? 'promised'
          : model.source === 'customer'
            ? `pays in ~${model.medianDays}d`
            : model.source === 'gc'
              ? `the GC pace here ~${model.medianDays}d`
              : model.source === 'segment'
                ? model.paceWords
                : `company pace ~${model.medianDays}d`
      basis = model.source === 'promised' || model.source === 'customer' ? model.source : 'company'
    } else {
      expectedYmd = addDays(item.dateYmd ?? data.todayYmd, DEFAULT_PAY_DAYS)
      source = `no history · ${DEFAULT_PAY_DAYS}d default`
      basis = 'default'
    }
    const pace = pileRead ? pileRead.paceDays : model && model.source !== 'promised' ? model.medianDays : null
    const graceDays = lateWithinDays(pace)
    const sched = scheduleReceipt(expectedYmd, data.todayYmd, { graceDays })
    if (sched.status === 'doubtful') {
      doubtful.push({ label: item.label, usd: item.amount, daysLate: sched.daysLate })
      continue
    }
    out.push({
      ymd: sched.ymd,
      usd: item.amount,
      label: item.label,
      kind: 'receipt',
      source: sched.status === 'late' ? `${sched.daysLate}d late — assumed within ${graceDays}d${pace != null ? ' by their pace' : ''}` : source,
      basis: sched.status === 'late' ? 'late' : basis,
    })
  }
  return { receipts: out.sort((a, b) => (a.ymd < b.ymd ? -1 : a.ymd > b.ymd ? 1 : 0)), doubtful }
}

type ForecastBill = BridgeData['bills'][number] & { reserve?: boolean }

/** Cash and Money owed use the same open balances, net of partial payments and credits.
 * The bank stays as read. A reserve is a forecast entry, never a payment. */
export function buildBills(data: BridgeData, fin: DashboardFinancials | null): ForecastBill[] {
  if (!fin) return [...data.bills]
  const today = data.todayYmd
  const end = ymdAddDays(today, BRIDGE_DAYS_AHEAD)
  const out: ForecastBill[] = []
  const reserve = (label: string, usd: number) => {
    if (usd) out.push({ label, ymd: today, usd, reserve: true })
  }
  const byRun = new Map<string, number>()
  const byDue = new Map<string, number>()
  let overdue = 0
  let undated = 0
  for (const item of fin.ap.items) {
    if (item.key.startsWith('supply:')) {
      const due = fin.apBills[item.key]?.dueDateYmd
      if (!due) undated += item.amount
      else if (due < today) overdue += item.amount
      else if (due <= end) byDue.set(due, (byDue.get(due) ?? 0) + item.amount)
    }
    const run = fin.ap.subPay?.[item.key]?.ymd
    if (run && run >= today && run <= end) byRun.set(run, (byRun.get(run) ?? 0) + item.amount)
  }
  reserve('Overdue supply bills', overdue)
  reserve('Supply bills without a date', undated)
  reserve('Payroll reports unpaid', fin.ap.payrollTotal)
  reserve('Payroll in progress (estimated)', fin.ap.upcomingTotal)
  for (const [ymd, usd] of byDue) out.push({ ymd, usd, label: 'Supply invoices due' })
  for (const [ymd, usd] of byRun) out.push({ ymd, usd, label: 'Sub labor owed' })

  // Work through today is already reserved. Each Friday covers only days since the
  // previous forecast cutoff. A Friday start therefore has a full week ahead.
  let previous = today
  for (const ymd of upcomingFridays(today, BRIDGE_DAYS_AHEAD)) {
    const days = (Date.parse(ymd) - Date.parse(previous)) / 86_400_000
    const usd = Math.round(data.payrollWeeklyEstUsd * days / 7 * 100) / 100
    if (usd > 0) out.push({ label: 'Payroll (estimated)', ymd, usd })
    previous = ymd
  }
  return out.sort((a, b) => a.ymd.localeCompare(b.ymd))
}

export function supplyToReview(bills: ForecastBill[], through: string) {
  const bill = bills.find((b) => b.ymd <= through && b.usd > 0 && (b.label === 'Overdue supply bills' || b.label === 'Supply invoices due'))
  return bill ? { ymd: bill.ymd, usd: bill.usd, overdue: !!bill.reserve } : null
}

/**
 * The Bridge's first screen as the weekly email: the page's chain from the reads, with no step pressed.
 */
export function buildWeekMailFromReads(reads: MondaySheetReads, opts: WeekMailOptions = {}): WeekMail {
  const { data, fin, bank, vectorInputs, weeksInputs } = reads
  const todayYmd = data.todayYmd
  const weeks = BRIDGE_DAYS_BACK / 7

  // Cash on hand: the bank's accounts the owner counts, or the typed figure rolled through the ledger.
  const accounts = bank ? buildCashAccounts({ bank, names: opts.bankNames ?? new Map<string, string>(), out: opts.accountsOut ?? [] }) : null
  const typedRolled = data.cashSetting ? cashTodayFromAsOf({ cashAsOfUsd: data.cashSetting.usd, asOfYmd: data.cashSetting.asOfYmd, todayYmd, bankFlowByDay: data.bankFlowByDay }) : null
  const cashToday = accounts ? accounts.countedUsd : typedRolled

  const collectDesk = buildCollectDeskFrom(fin, data, reads.collectReads)
  const { receipts, doubtful } = buildReceipts({ data, fin, collectDesk })
  const bills = buildBills(data, fin)
  const forecast =
    cashToday != null
      ? buildCashForecast({ todayYmd, daysAhead: BRIDGE_DAYS_AHEAD, cashTodayUsd: cashToday, floorUsd: data.floorUsd, events: [...bills.map((b) => ({ ymd: b.ymd, usd: b.usd, label: b.label, kind: 'bill' as const })), ...receipts], dailyDrainUsd: data.dailyDrainUsd })
      : null

  const buildPace = reads.buildInputs ? buildBuildPace(reads.buildInputs) : null
  const billPile = reads.billJobs ? buildBillPile({ jobs: reads.billJobs, points: reads.buildInputs?.points ?? [], todayYmd }) : null
  const demand = reads.demandInputs ? buildDemand(reads.demandInputs) : null
  // What Market is worth (punch list #318): the bids and the estimates sent, each through its own won rate, as the
  // page reads it. It waits for both reads, as the page does; with either missing Market reads the dollars that came in.
  const bidWins = reads.bidsSent ? buildBidWins({ todayYmd, windowStart: data.windowStart, bids: reads.bidsSent }) : null
  const estimateWins = reads.estimatesSent ? buildEstimateWins({ todayYmd, windowStart: data.windowStart, estimates: reads.estimatesSent }) : null
  const marketWorth = bidWins && estimateWins ? buildMarketWorth(bidWins, estimateWins) : null
  const thisWeek = payWeekContaining(todayYmd)

  // The made tile's weeks: the eight-week grid on recorded and approved time; the steps take the field's pace from it.
  const weeksRange = vectorRangeFor('weeks', todayYmd)
  let headline: Headline | null = null
  if (weeksInputs && vectorInputs) {
    const common = { zoom: 'weeks' as const, anchorYmd: weeksRange.end, todayYmd, people: vectorInputs.people, wages: vectorInputs.wages, sessions: weeksInputs.sessions, ratePerHourByJob: weeksInputs.ratePerHourByJob, assumedHalfJobs: weeksInputs.assumedHalfJobs, jobLabels: weeksInputs.jobLabels }
    headline = buildHeadline({ recorded: buildVectorGrid({ ...common, mode: 'recorded' }), approved: buildVectorGrid({ ...common, ratePerHourByJob: weeksInputs.approvedRatePerHourByJob ?? common.ratePerHourByJob, mode: 'approved' }) })
  }
  const fieldPace = weeksInputs ? fieldPaceByHours({ sessions: weeksInputs.sessions, ratePerHourByJob: weeksInputs.ratePerHourByJob, approvedRatePerHourByJob: weeksInputs.approvedRatePerHourByJob, windowStart: data.windowStart, todayYmd, weeks }) : null

  // The five steps: Bill and Collect from the piles and the window's flows by day, as the page reads them.
  const sumWindow = (m: Map<string, number>): number => {
    let s = 0
    for (const [ymd, usd] of m) if (ymd >= data.windowStart && ymd <= todayYmd) s += usd
    return s
  }
  const billedPerWeek = sumWindow(data.invoicesSentByDay) / weeks
  const paidPerWeek = sumWindow(data.paymentsReceivedByDay) / weeks
  const late = receipts.filter((r) => r.basis === 'late')
  const lateCount = late.length + doubtful.length
  const build = buildPace ? withFieldPaces(buildPace.stageInput, fieldPace?.earnedPerWeekUsd ?? null) : null
  const finishedPerWeek = fieldPace?.earnedPerWeekUsd ?? data.totals.earnedUsd / weeks
  const stageInput: StageFlowInput = {
    market: demand ? { ...demand.market, worth: marketWorthInput(marketWorth, bidWins, estimateWins) } : null,
    sales: demand ? { ...demand.sales, soldPerWeekUsd: buildPace?.soldPerWeekUsd ?? null } : null,
    fieldPerWeekUsd: build?.outPerWeekUsd ?? null,
    bill: billPile ? billStageInput(billPile, finishedPerWeek, billedPerWeek) : null,
    collect: collectDesk
      ? { pileUsd: collectDesk.pile.byState.late.usd + collectDesk.pile.byState.broken.usd + collectDesk.pile.byState.doubtful.usd, notDueUsd: collectDesk.pile.byState.notdue.usd + collectDesk.pile.byState.promised.usd, pileCount: collectDesk.pile.pastDueCount, inPerWeekUsd: billedPerWeek, outPerWeekUsd: paidPerWeek, lateCount: collectDesk.pile.pastDueCount }
      : fin
        ? { pileUsd: fin.ar.total, pileCount: fin.ar.count, inPerWeekUsd: billedPerWeek, outPerWeekUsd: paidPerWeek, lateCount }
        : null,
    build,
    // No call holds a step for the week: the red follows today's reading.
    heldLinkId: null,
    // The mail is built once the reads are in: a demand read that failed is a gap, not a loader in flight.
    demandLoading: false,
  }
  const stageFlow = buildStageFlow(stageInput)

  // Today's numbers behind the moves.
  const moveNumbers = {
    bill: billPile ? billPile.knownUsd : null,
    chase: late.reduce((s, r) => s + r.usd, 0) + doubtful.reduce((s, d) => s + d.usd, 0),
    approve: data.crew.pendingClosedHours,
    price: data.earned.noRevenueJobs.length,
    pct: data.earned.assumedHalfJobs.length,
  }
  const model = buildWeekCall({
    todayYmd,
    weekStart: thisWeek.start,
    headline,
    forecast,
    cashTodayUsd: cashToday,
    cashNote: accounts?.note ?? null,
    cashMayLead: WEEK_CASH_MAY_LEAD && bank != null,
    flow: stageFlow,
    moveNumbers,
    counts: { billJobs: billPile?.knownJobs ?? null, lateInvoices: lateCount },
    supplyDue: forecast ? supplyToReview(bills, forecast.lowest.ymd) : null,
    dayLabel: md,
  })
  // The two balances, from the page's own figures (`Bridge.tsx`): cash on hand, what customers owe less what the
  // company owes, and a day's burn of payroll and overhead for the runway.
  const burnPerDayUsd = burnPerDay({ payrollPerWeekUsd: data.payrollWeeklyEstUsd, overheadPerDayUsd: data.dailyDrainUsd })
  const money = {
    cash: cashLine({ forecast, cashTodayUsd: cashToday, cashNote: accounts?.note ?? null, todayYmd, dayLabel: md, burnPerDayUsd }),
    accrual: accrualLine({ cashUsd: cashToday, owedToYouUsd: fin ? fin.ar.total : null, owedByYouUsd: fin ? fin.ap.total : null, burnPerDayUsd }),
    foot: runwayFoot(burnPerDayUsd),
  }
  const marketIsWorth = marketPaceIsWorth(stageInput)
  // Punch list #301: the bills an in kind deal pays are in no receipt, no pile and no balance above (`fin.ar` leaves
  // them out), so the mail says so beside what the owner chose to leave out.
  const inKindLine = arInKindLine(fin?.arInKind)
  const leftOut = [reads.leftOut?.length ? leftOutWords(reads.leftOut) : '', inKindLine ? `${inKindLine}.` : ''].filter(Boolean).join(' ')
  const strip = buildFlowStrip(stageFlow, { market: todayPace(stageInput, 'market'), sales: todayPace(stageInput, 'sales'), build: todayPace(stageInput, 'build'), bill: todayPace(stageInput, 'bill'), collect: todayPace(stageInput, 'collect') }, { marketIsWorth })
  return { weekLabel: formatPayWeekLabel(thisWeek), todayLabel: md(todayYmd), model, money, strip, marketParts: marketIsWorth && marketWorth ? marketWorth.parts : [], leftOut, gaps: reads.gaps }
}
