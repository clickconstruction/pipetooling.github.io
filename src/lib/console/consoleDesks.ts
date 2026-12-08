/**
 * The Console, the lines the Bridge's desks work out (punch list #463, step 3, piece 4): eleven people's lines of
 * the Sales, Build, Bill and Collect bands, each read from the one reading the Bridge makes (`useBridgeReading`)
 * and counted by the desk's own kernel, so the Console and the desk cannot show two numbers.
 *
 * - *Bids past their answer day* is the bids on the Sales desk's pile that are past their asker's usual answer:
 *   the rows the desk marks late, and each bid its story says is past. The day is the oldest of them was sent.
 * - *Estimates sent with no answer* is the Sales desk's own count, *N sent and not answered* on The estimates row.
 * - *Jobs with nobody on them* is the Build desk's Stalled tile, and *Jobs waiting with a reason* its Waits tile.
 * - *Jobs with no percent* is the open jobs with a contract and no %, the count on the Bridge's **Set the percents**
 *   strip (`buildPctPrompt`), the door this line opens.
 * - *Jobs with hours and no price* and *Jobs with work not billed* are the Bill desk's leaks, the rows under
 *   **Every leak**: the first its no-price rows, the second its never-billed rows and its remainders.
 * - *Bills marked billed with no send on file* is the Bill desk's rows under *Did the customer get these?*.
 * - *Payers whose next move is a statement* and *Payers to call* are the Collect desk's call sheet, split as the
 *   sheet splits it: a statement alone, or a call. *Send the statement, then call* is a call. Together they are the
 *   sheet's *N moves*.
 * - *Broken promises* is the bills past the day the payer named, the desk's *past a promise* count.
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import type { BillDesk } from '../bridge/bill/billDesk'
import type { BuildDesk } from '../bridge/build/buildDesk'
import { buildCollectSheet, collectMoveFor, collectWaitingWords } from '../bridge/collect/collectMoves'
import type { CollectPayerCut } from '../bridge/collect/collectPayers'
import type { SalesDesk } from '../bridge/sales/salesDesk'
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const DESK_READERS = [
  'bids_past_their_pace',
  'estimates_unanswered',
  'jobs_stalled',
  'jobs_waiting',
  'jobs_no_percent',
  'jobs_no_price',
  'jobs_missed_billing',
  'bills_hand_marked',
  'payers_to_statement',
  'payers_to_call',
  'promises_broken',
] as const satisfies readonly ConsoleReader[]
export type DeskReader = (typeof DESK_READERS)[number]

/** The step each of them is the people's side of. */
export const DESK_STEPS: Record<DeskReader, string> = {
  bids_past_their_pace: 'sales.record',
  estimates_unanswered: 'sales.estimate',
  jobs_stalled: 'build.stalled',
  jobs_waiting: 'build.waits',
  jobs_no_percent: 'build.percent',
  jobs_no_price: 'bill.price',
  jobs_missed_billing: 'bill.missed',
  bills_hand_marked: 'bill.send',
  payers_to_statement: 'collect.statement',
  payers_to_call: 'collect.call',
  promises_broken: 'collect.promise',
}

/** What the Console takes of the Sales desk. */
export type SalesDeskRead = { askers: ReadonlyArray<{ bids: ReadonlyArray<{ pastDays: number; sentYmd: string }> }>; pile: Pick<SalesDesk['pile'], 'estimates'>; calls: Pick<SalesDesk['calls'], 'count'> }
/** What it takes of the Build desk: the two tiles' jobs. */
export type BuildDeskRead = Pick<BuildDesk['totals'], 'stalledJobs' | 'waitsJobs'>
/** What it takes of the Bill desk: the leaks and the hand-marked bills, by kind alone. */
export type BillDeskRead = { leaks: ReadonlyArray<Pick<BillDesk['leaks'][number], 'kind'>>; handMarked: ReadonlyArray<unknown> }
/** What it takes of the Collect desk: the payers on the sheet, the day, and the bills past a promise. */
export type CollectDeskRead = { cut: CollectPayerCut; todayYmd: string; brokenBills: number }

export type DesksInput = {
  /** The Sales desk, read once the Sales band is open. */
  sales: OnceRead<SalesDeskRead>
  /** The Build desk with its own reads in, read once the Build band is open. */
  build: OnceRead<BuildDeskRead>
  /** The open jobs with a contract and no %, read with the page. */
  noPercent: OnceRead<number>
  /** The Bill desk, read once the Bill band is open. */
  bill: OnceRead<BillDeskRead>
  /** The Collect desk, read with the page. */
  collect: OnceRead<CollectDeskRead>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))
const plain = (count: number): SideRead => ({ count: Math.max(0, count) })

/** The bids past their asker's usual answer, with the day the oldest was sent and the calls the desk names. */
export function bidsPastRead(desk: SalesDeskRead): SideRead {
  const past = desk.askers.flatMap((a) => a.bids.filter((b) => b.pastDays > 0))
  if (past.length === 0) return { count: 0 }
  const oldestYmd = past.reduce((oldest, b) => (b.sentYmd < oldest ? b.sentYmd : oldest), past[0]!.sentYmd)
  const calls = desk.calls.count
  return { count: past.length, oldestYmd, more: calls > 0 ? `The Sales desk names ${n(calls)} ${calls === 1 ? 'call' : 'calls'} this week.` : null }
}

/** The estimates sent and not answered, as the Sales desk counts them. */
export const estimatesRead = (desk: SalesDeskRead): SideRead => plain(desk.pile.estimates)

/** The jobs with no field hours in the desk's window and no wait named. */
export const stalledRead = (desk: BuildDeskRead): SideRead => plain(desk.stalledJobs)

/** The quiet jobs somebody marked as waiting. */
export const waitingRead = (desk: BuildDeskRead): SideRead => plain(desk.waitsJobs)

/** The jobs with hours and no price to bill them at. */
export const noPriceRead = (desk: BillDeskRead): SideRead => plain(desk.leaks.filter((l) => l.kind === 'no-price').length)

/** The jobs at 100% with nothing billed and the remainders behind a part-bill, with how many of each. */
export function missedRead(desk: BillDeskRead): SideRead {
  const never = desk.leaks.filter((l) => l.kind === 'never-billed').length
  const remainder = desk.leaks.filter((l) => l.kind === 'remainder').length
  if (never + remainder === 0) return { count: 0 }
  const parts: string[] = []
  if (never > 0) parts.push(`${n(never)} finished with nothing billed.`)
  if (remainder > 0) parts.push(`${n(remainder)} with a remainder behind a part bill.`)
  return { count: never + remainder, more: parts.join(' ') }
}

/** The bills marked billed by hand with no send on file. */
export const handMarkedRead = (desk: BillDeskRead): SideRead => plain(desk.handMarked.length)

/** The call sheet's counts. A lien paper beside a move changes neither its kind nor its place, so the sheet is counted with none. */
export function collectSheetCounts(desk: CollectDeskRead): { calls: number; statements: number; waiting: number } {
  const sheet = buildCollectSheet(desk.cut, (p) => collectMoveFor(p, { todayYmd: desk.todayYmd, dayLabel: (ymd) => ymd }))
  return { calls: sheet.calls, statements: sheet.statements, waiting: sheet.waiting }
}

/** The payers on the sheet whose move is a statement alone. */
export const statementsRead = (desk: CollectDeskRead): SideRead => plain(collectSheetCounts(desk).statements)

/** The payers on the sheet whose move is a call, with the payers who wait off the sheet. */
export function callsToMakeRead(desk: CollectDeskRead): SideRead {
  const sheet = collectSheetCounts(desk)
  if (sheet.calls <= 0) return { count: 0 }
  return { count: sheet.calls, more: sheet.waiting > 0 ? collectWaitingWords(sheet.waiting) : null }
}

/** The bills past the day the payer named. */
export const brokenRead = (desk: CollectDeskRead): SideRead => plain(desk.brokenBills)

/** What the four bands draw for the lines the desks work out. */
export function deskSides(input: DesksInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, DESK_STEPS.bids_past_their_pace, input.sales, bidsPastRead)
  putPeopleRead(sides, DESK_STEPS.estimates_unanswered, input.sales, estimatesRead)
  putPeopleRead(sides, DESK_STEPS.jobs_stalled, input.build, stalledRead)
  putPeopleRead(sides, DESK_STEPS.jobs_waiting, input.build, waitingRead)
  putPeopleRead(sides, DESK_STEPS.jobs_no_percent, input.noPercent, plain)
  putPeopleRead(sides, DESK_STEPS.jobs_no_price, input.bill, noPriceRead)
  putPeopleRead(sides, DESK_STEPS.jobs_missed_billing, input.bill, missedRead)
  putPeopleRead(sides, DESK_STEPS.bills_hand_marked, input.bill, handMarkedRead)
  putPeopleRead(sides, DESK_STEPS.payers_to_statement, input.collect, statementsRead)
  putPeopleRead(sides, DESK_STEPS.payers_to_call, input.collect, callsToMakeRead)
  putPeopleRead(sides, DESK_STEPS.promises_broken, input.collect, brokenRead)
  return sides
}
