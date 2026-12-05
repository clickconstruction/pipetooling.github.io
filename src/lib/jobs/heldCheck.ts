/**
 * A held check (punch list #437, piece 3). A check is recorded the day it comes and counted the day the bank
 * makes it good. Between the two it is *held* for its bills: the office says which bills once, and nothing is
 * counted, marked paid or released on it until the bank has posted the check and its day has come.
 *
 * The record is `held_checks` and `held_check_lines` (v2.9344). The presses are `hold_check_for_bills`,
 * `let_held_check_go` and `pair_held_check`. The count is the database's own (`_held_check_count_day`, the
 * count's migration): this kernel says the same day so a screen can name it, and never counts anything itself.
 *
 * What is here:
 *  - what a deposited check fits (`heldCheckFit`): open bills that come to the check to the cent. The bank's name
 *    for a check is rarely the customer's, so the amount finds the bills and the name only breaks a tie;
 *  - where a hold stands (`heldCheckStanding`), from its row and what the bank says of its deposit;
 *  - the hold's lines and its three totals (`heldCheckTotals`, `holdDraftProblem`);
 *  - what each screen says: the Dashboard's lines, the chip, and Payoffs' waiting step.
 *
 * Every sentence marks its values with `val`. Pure; tested beside it. The reads are `heldCheckIo.ts`.
 */
import { ymdAddDays } from '../../utils/dateUtils'
import { countedLabel } from '../batchWords'
import { moneyWords } from '../moneyParts'
import { plainSentence, val } from '../valuesInPlace'
import { isBankReturnReason } from './bankReturnedDeposits'
import { formatYmdMonthDay } from './billedExpectedPay'
import { checkName, checkNumberKey, type BankCheck } from './checkCleared'
import { CHECK_CLEAR_DAYS } from './checkClearing'
import { lienDeskJobNumber } from './lienJobLabel'
import { lienPayoffBills, lienPlaceKey } from './lienPayoff'

// ---------- The rows ----------

/** One `held_checks` row, as the screens read it. */
export type HeldCheckRow = {
  id: string
  /** The bank's row of the deposit. Null while the check is in the drawer. */
  mercury_transaction_id: string | null
  check_number: string | null
  check_amount: number | string
  payer_name: string | null
  received_on: string | null
  deposited_on: string | null
  bank_day: string | null
  held_at: string
  /** The bank could not read the check: it is back in the drawer. */
  unread_at: string | null
  counted_on: string | null
  ended_at: string | null
  end_reason: string | null
  end_note: string | null
}

/** One `held_check_lines` row: a bill the check is held for. */
export type HeldCheckLineRow = {
  id: string
  held_check_id: string
  job_id: string
  invoice_id: string
  amount: number | string
  counted_at: string | null
  payment_id: string | null
  /** Why the count left this line held: its bill changed, or was paid another way. */
  left_reason: string | null
}

export const HELD_CHECK_COLUMNS = 'id, mercury_transaction_id, check_number, check_amount, payer_name, received_on, deposited_on, bank_day, held_at, unread_at, counted_on, ended_at, end_reason, end_note'
export const HELD_CHECK_LINE_COLUMNS = 'id, held_check_id, job_id, invoice_id, amount, counted_at, payment_id, left_reason'

/** A check in the drawer asks for its deposit after this many days. */
export const HELD_CHECK_DRAWER_ASK_DAYS = 3
/** How long the Dashboard keeps a hold's last word: a check that cleared, or one that came back. */
export const HELD_CHECK_NEWS_DAYS = 3

const cents = (v: number | string | null | undefined): number => Math.round((Number(v) || 0) * 100)
const usd = (c: number): number => Math.round(c) / 100
const isYmd = (s: string | null | undefined): s is string => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '')
const ymdOf = (s: string | null | undefined): string | null => (isYmd((s ?? '').slice(0, 10)) ? (s as string).slice(0, 10) : null)
const day = (ymd: string | null | undefined): string => val('day', formatYmdMonthDay(ymd ?? ''))
const money = (n: number): string => val('money', moneyWords(n))
const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const bill = (n: number): string => (n === 1 ? 'bill' : 'bills')
const lien = (n: number): string => (n === 1 ? 'lien' : 'liens')

// ---------- The day a held check counts ----------

/**
 * The day the bank is expected to make a check good, before it has posted: the day the bank named, else seven
 * days from the deposit. Null for a check with neither day, one still in the drawer.
 *
 * This is the database's rule (`_held_check_count_day`), and the two must say the same day. Which day counts a
 * held check is an open call on the card (asked 2026-12-04): this card's rule, the bank's named day, against
 * punch list #477's seven days from the deposit or the bank's day when later. It is one function here and one
 * there.
 */
export function heldCheckExpectedYmd(check: { depositedYmd: string | null; bankDayYmd: string | null }): string | null {
  if (isYmd(check.bankDayYmd)) return check.bankDayYmd
  return isYmd(check.depositedYmd) ? ymdAddDays(check.depositedYmd, CHECK_CLEAR_DAYS) : null
}

/** The day a held check counts once the bank has posted it: the expected day, and never before the posting. Null until it posts. */
export function heldCheckCountYmd(check: { depositedYmd: string | null; postedYmd: string | null; bankDayYmd: string | null }): string | null {
  if (!isYmd(check.postedYmd)) return null
  const expected = heldCheckExpectedYmd(check)
  return expected && expected > check.postedYmd ? expected : check.postedYmd
}

// ---------- Where a hold stands ----------

/**
 * - `in_drawer`: held by hand, not deposited.
 * - `unread`: the bank could not read it. It is back in the drawer with its hold.
 * - `at_bank`: deposited. Nothing counts, before the bank posts it and after.
 * - `late`: the bank's day has come and the bank has not posted it.
 * - `due`: posted, and its day has come. The count runs by itself: this is the moment before it has.
 * - `counted_in_part`: the count ran and left a line held, with its reason.
 * - `counted`, `came_back`, `let_go`: the hold's one end.
 */
export type HeldCheckState = 'in_drawer' | 'unread' | 'at_bank' | 'late' | 'due' | 'counted_in_part' | 'counted' | 'came_back' | 'let_go'

export type HeldCheckStanding = {
  state: HeldCheckState
  /** The hold has not ended. */
  live: boolean
  /** The day it counts, or counted. Null in the drawer. */
  countYmd: string | null
  /** The day the bank posted it, when it has and the bank's row was read. */
  postedYmd: string | null
  /** A check in the drawer three days or more: ask for its deposit. */
  askDeposit: boolean
  /** The bank's words when it sent the check back. */
  bankReason: string | null
}

/**
 * Where a hold stands as of `todayYmd`. `bank` is the bank's row of its deposit (`checkCleared.ts`), or null when
 * the hold has none or the row was not read: the hold's own copy of the bank's days then stands in.
 */
export function heldCheckStanding(hold: HeldCheckRow, lines: ReadonlyArray<Pick<HeldCheckLineRow, 'counted_at'>>, bank: BankCheck | null, todayYmd: string): HeldCheckStanding {
  const base = { postedYmd: bank?.postedYmd ?? null, askDeposit: false, bankReason: null as string | null }
  if (hold.ended_at) {
    const state: HeldCheckState = hold.end_reason === 'counted' ? 'counted' : hold.end_reason === 'came_back' ? 'came_back' : 'let_go'
    const reason = state === 'came_back' ? (hold.end_note ?? '').trim() || (bank?.failureReason ?? '').trim() || null : null
    return { ...base, state, live: false, countYmd: state === 'counted' ? ymdOf(hold.counted_on) : null, bankReason: reason }
  }
  if (lines.some((l) => l.counted_at)) return { ...base, state: 'counted_in_part', live: true, countYmd: ymdOf(hold.counted_on) }
  if (!hold.mercury_transaction_id) {
    const since = ymdOf(hold.unread_at) ?? ymdOf(hold.received_on) ?? ymdOf(hold.held_at)
    const askDeposit = Boolean(since) && ymdAddDays(since!, HELD_CHECK_DRAWER_ASK_DAYS) <= todayYmd
    return { ...base, postedYmd: null, state: hold.unread_at ? 'unread' : 'in_drawer', live: true, countYmd: null, askDeposit }
  }
  const depositedYmd = bank?.depositedYmd || ymdOf(hold.deposited_on)
  const bankDayYmd = bank ? bank.bankDayYmd : ymdOf(hold.bank_day)
  const status = (bank?.status ?? '').trim().toLowerCase()
  // A failed row the count has not ended yet: say what the count is about to do.
  if (bank && (status === 'failed' || status === 'cancelled')) {
    const cameBack = status === 'failed' && (Boolean(bank.postedYmd) || isBankReturnReason(bank.failureReason))
    return { ...base, state: cameBack ? 'came_back' : 'unread', live: true, countYmd: null, bankReason: cameBack ? (bank.failureReason ?? '').trim() || null : null }
  }
  const expected = heldCheckExpectedYmd({ depositedYmd, bankDayYmd })
  if (!bank?.postedYmd) {
    const late = Boolean(bank) && Boolean(expected) && expected! < todayYmd
    return { ...base, state: late ? 'late' : 'at_bank', live: true, countYmd: expected }
  }
  const countYmd = heldCheckCountYmd({ depositedYmd, postedYmd: bank.postedYmd, bankDayYmd })
  return { ...base, state: countYmd && countYmd <= todayYmd ? 'due' : 'at_bank', live: true, countYmd }
}

/** A hold a bill still waits on: live, and this line not counted. */
export function heldLineWaits(standing: Pick<HeldCheckStanding, 'live'>, line: Pick<HeldCheckLineRow, 'counted_at'>): boolean {
  return standing.live && !line.counted_at
}

// ---------- What a deposited check fits ----------

/** One sent bill that still owes, as the fit and the hold read it. */
export type HeldCheckOpenBill = {
  invoiceId: string
  jobId: string
  jobNumber: string
  jobName: string
  /** The payer as the app knows them: the customer's id, else their name's key. */
  payerKey: string
  payerName: string
  /** The job's address. */
  place: string | null
  /** The day the bill was sent. */
  sentYmd: string | null
  /** What the bill still owes, less what other live holds keep for it. */
  open: number
  /** The job has a filed lien on record. */
  liened: boolean
}

/** The rows `heldCheckOpenBills` reads: jobs with sent bills, their bills and payments, and the liens on record. */
export type HeldCheckBillRows = {
  jobs: Array<{ id: string; hcp_number: string | null; click_number: string | null; job_name: string | null; job_address: string | null; customer_id: string | null; customer_name: string | null; revenue: number | string | null }>
  invoices: Array<{ id: string; job_id: string; status: string | null; amount: number | string | null; sequence_order?: number | null; billed_at?: string | null; stripe_invoice_id?: string | null }>
  payments: Array<{ job_id: string; invoice_id: string | null; amount: number | string | null }>
  /** A customer's own name by id. A job with no customer row is named by what the job says. */
  customerNames: Record<string, string>
  lienedJobIds: ReadonlyArray<string>
}

/**
 * The sent bills that still owe, each net of what it has been paid under the one payment rule (`lienPayoffBills`)
 * and of what live holds already keep for it (`heldByInvoice`). A bill with nothing left is left out. Also each
 * job's label, for a line whose bill is no longer open.
 */
export function heldCheckOpenBills(rows: HeldCheckBillRows & { heldByInvoice?: Record<string, number> }): { bills: HeldCheckOpenBill[]; jobLabel: Record<string, string> } {
  const liened = new Set(rows.lienedJobIds)
  const bills: HeldCheckOpenBill[] = []
  const jobLabel: Record<string, string> = {}
  for (const j of rows.jobs) {
    const jobNumber = lienDeskJobNumber(j, j.id)
    const jobName = (j.job_name ?? '').trim()
    jobLabel[j.id] = [jobNumber, jobName].filter(Boolean).join(' ')
    const payerName = (j.customer_id ? rows.customerNames[j.customer_id] : '') || (j.customer_name ?? '').trim()
    const payerKey = j.customer_id || payerNameKey(payerName) || `job:${j.id}`
    const mine = rows.invoices.filter((i) => i.job_id === j.id)
    const paid = rows.payments.filter((p) => p.job_id === j.id)
    for (const b of lienPayoffBills(j.id, mine, paid, j.revenue)) {
      const open = usd(cents(b.open) - cents(rows.heldByInvoice?.[b.invoiceId]))
      if (open <= 0) continue
      bills.push({ invoiceId: b.invoiceId, jobId: j.id, jobNumber, jobName, payerKey, payerName, place: (j.job_address ?? '').trim() || null, sentYmd: b.billedYmd || null, open, liened: liened.has(j.id) })
    }
  }
  return { bills, jobLabel }
}

/** How the bills of a fit belong together: one bill, one job's, one place's, or all of one payer's. */
export type HeldCheckFitKind = 'bill' | 'job' | 'place' | 'payer'

export type HeldCheckFit = {
  kind: HeldCheckFitKind
  /** Liened ones first, then oldest sent. */
  bills: HeldCheckOpenBill[]
  payerName: string
  place: string | null
  /** How many of the bills' jobs have a filed lien on record. */
  liens: number
}

/** `ways` is how many different sets of bills come to the check to the cent. A fit is offered only when one stands out. */
export type HeldCheckFitAnswer = { fit: HeldCheckFit | null; ways: number }

const NAME_NOISE = new Set(['llc', 'inc', 'co', 'corp', 'company', 'ltd', 'lp', 'llp', 'the', 'and', 'of'])

/** A payer's name as two are compared: its words, lower case, without *LLC*, *Inc* and the like. */
export function payerNameKey(name: string | null | undefined): string {
  return (name ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !NAME_NOISE.has(w))
    .join(' ')
}

/** Whether the bank's name for a check and a customer's name are the same payer: the same words, or one inside the other. */
export function payerNamesAgree(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = payerNameKey(a)
  const y = payerNameKey(b)
  if (x.length < 4 || y.length < 4) return false
  return x === y || ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `)
}

const billOrder = (a: HeldCheckOpenBill, b: HeldCheckOpenBill): number =>
  Number(b.liened) - Number(a.liened) || (a.sentYmd ?? '9999').localeCompare(b.sentYmd ?? '9999') || a.jobNumber.localeCompare(b.jobNumber) || a.invoiceId.localeCompare(b.invoiceId)

const FIT_ORDER: ReadonlyArray<HeldCheckFitKind> = ['bill', 'job', 'place', 'payer']

function fitOf(kind: HeldCheckFitKind, bills: ReadonlyArray<HeldCheckOpenBill>): HeldCheckFit {
  const sorted = [...bills].sort(billOrder)
  const places = new Set(sorted.map((b) => lienPlaceKey(b.place)).filter(Boolean))
  return {
    kind,
    bills: sorted,
    payerName: sorted[0]?.payerName ?? '',
    place: places.size === 1 ? (sorted.find((b) => (b.place ?? '').trim())?.place ?? null) : null,
    liens: new Set(sorted.filter((b) => b.liened).map((b) => b.jobId)).size,
  }
}

/**
 * What a check fits: the sets of open bills that come to its amount to the cent. A set is one bill, every open
 * bill of one job, every open bill of one payer at one place, or every open bill of one payer. With one such set
 * it is the fit. With several, the one whose payer the bank names is the fit, and with none or two of those
 * nothing is offered: the office says which bills.
 */
export function heldCheckFit(check: { amount: number; payerName?: string | null }, bills: ReadonlyArray<HeldCheckOpenBill>): HeldCheckFitAnswer {
  const want = cents(check.amount)
  if (want <= 0) return { fit: null, ways: 0 }
  const open = bills.filter((b) => cents(b.open) > 0)
  const found = new Map<string, HeldCheckFit>()
  const offer = (kind: HeldCheckFitKind, set: ReadonlyArray<HeldCheckOpenBill>) => {
    if (!set.length || set.reduce((s, b) => s + cents(b.open), 0) !== want) return
    const key = set
      .map((b) => b.invoiceId)
      .sort()
      .join(',')
    const had = found.get(key)
    if (!had || FIT_ORDER.indexOf(kind) < FIT_ORDER.indexOf(had.kind)) found.set(key, fitOf(kind, set))
  }
  const groups = (keyOf: (b: HeldCheckOpenBill) => string): HeldCheckOpenBill[][] => {
    const by = new Map<string, HeldCheckOpenBill[]>()
    for (const b of open) {
      const k = keyOf(b)
      if (!k) continue
      by.set(k, [...(by.get(k) ?? []), b])
    }
    return [...by.values()]
  }
  for (const b of open) offer('bill', [b])
  for (const g of groups((b) => b.jobId)) offer('job', g)
  for (const g of groups((b) => (lienPlaceKey(b.place) ? `${b.payerKey}|${lienPlaceKey(b.place)}` : ''))) offer('place', g)
  for (const g of groups((b) => b.payerKey)) offer('payer', g)
  const all = [...found.values()]
  if (all.length === 1) return { fit: all[0]!, ways: 1 }
  const named = all.filter((f) => payerNamesAgree(check.payerName, f.payerName))
  return { fit: named.length === 1 ? named[0]! : null, ways: all.length }
}

const jobLabel = (b: Pick<HeldCheckOpenBill, 'jobNumber' | 'jobName'>): string => [b.jobNumber, b.jobName].map((s) => s.trim()).filter(Boolean).join(' ')

/** What a check fits, in a sentence or two. */
export function heldCheckFitWords(answer: HeldCheckFitAnswer): string {
  const fit = answer.fit
  if (!fit) return answer.ways > 1 ? 'It fits open bills more than one way. Say which bills it is for.' : 'It fits no open bill to the cent. Say which bills it is for.'
  const n = fit.bills.length
  const count = val('count', String(n))
  const first = fit.bills[0]!
  const where =
    fit.kind === 'bill'
      ? `It fits ${count} bill on ${val('who', jobLabel(first))} to the cent.`
      : fit.kind === 'job'
        ? `It fits ${count} bills on ${val('who', jobLabel(first))} to the cent.`
        : fit.kind === 'place' && fit.place
          ? `It fits ${count} bills at ${val('who', fit.place)} to the cent.`
          : `It fits the ${count} open bills of ${val('who', fit.payerName || 'one payer')} to the cent.`
  if (!fit.liens) return where
  return `${where} ${n === 1 ? 'That bill sits' : 'Those bills sit'} behind ${val('count', String(fit.liens))} filed ${lien(fit.liens)}.`
}

export const HELD_CHECK_WORDS = {
  /** The Dashboard's line for a check nobody has held. */
  atBank: 'A check is at the bank.',
  /** Opens the hold with nothing placed. */
  somethingElse: 'It is for something else ›',
  /** Opens the hold when no fit stands out. */
  choose: 'Choose its bills ›',
  seeCheck: 'See the check ›',
  holdTitle: 'Hold a check',
  fromBank: 'The check, from the bank',
  fromDrawer: 'The check, in the drawer',
  fromBankFoot: 'The bank wrote these. Nothing here is typed.',
  whatFor: 'What this check is for',
  open: 'Open',
  holds: 'Holds',
  totalCheck: 'The check',
  totalHeld: 'Held for bills',
  totalLeft: 'Left',
  letGo: 'Let it go…',
  letGoTitle: 'Let this check go?',
  letGoConfirm: 'Let it go',
  letGoBody: 'The hold ends. Nothing was counted, so nothing has to be undone. Its bills read open with no check held for them.',
  pair: 'Pair it with its hold',
  openCase: 'Open the case ›',
  seeBills: 'See its bills ›',
  seeHold: 'See the hold ›',
  release: 'Release the liens ›',
  /** Needs you's press when more than one check has something to say: it opens the Checks card. */
  seeAll: 'See the checks ›',
  /** The name of the Checks card, where it is a window's title. */
  cardTitle: 'Checks',
  readFailed: 'The held checks could not be read.',
} as const

/** The press that holds a check for a fit: *Hold it for these 4 bills*. */
export function holdFitLabel(n: number): string {
  return n === 1 ? 'Hold it for this bill' : countedLabel('Hold it for these', n, ['bill', 'bills'])
}

/** The hold's own press: *Hold this check for 4 bills*. With nothing placed it reads *Hold this check* and is dead. */
export function holdLabel(n: number): string {
  return n > 0 ? `Hold this check for ${n} ${bill(n)}` : 'Hold this check'
}

// ---------- The hold's lines and its three totals ----------

/** One line of a hold being made: a bill and what the check holds for it. */
export type HoldDraftLine = { invoiceId: string; amount: number }

/** A fit as the hold's lines: each bill for all it has open. */
export function holdDraftFromFit(fit: HeldCheckFit | null): HoldDraftLine[] {
  return fit ? fit.bills.map((b) => ({ invoiceId: b.invoiceId, amount: usd(cents(b.open)) })) : []
}

export type HeldCheckTotals = { check: number; held: number; left: number }

/** The three totals: the check, what is held for bills, and what is left. */
export function heldCheckTotals(checkAmount: number | string, lines: ReadonlyArray<{ amount: number | string }>): HeldCheckTotals {
  const check = cents(checkAmount)
  const held = lines.reduce((s, l) => s + Math.max(0, cents(l.amount)), 0)
  return { check: usd(check), held: usd(held), left: usd(check - held) }
}

/** Why a hold cannot be made as drawn, in the database's own words, or null when it can. */
export function holdDraftProblem(checkAmount: number | string, lines: ReadonlyArray<HoldDraftLine>, bills: ReadonlyArray<Pick<HeldCheckOpenBill, 'invoiceId' | 'open'>>): string | null {
  const placed = lines.filter((l) => cents(l.amount) > 0)
  if (!placed.length) return 'Say which bills the check is for'
  const open = new Map(bills.map((b) => [b.invoiceId, cents(b.open)]))
  if (placed.some((l) => cents(l.amount) > (open.get(l.invoiceId) ?? 0))) return 'A line is more than its bill has open'
  if (heldCheckTotals(checkAmount, placed).left < 0) return 'The lines come to more than the check'
  return null
}

/** The lines as `hold_check_for_bills` reads them. A line with nothing placed is left out. */
export function holdLinesPayload(lines: ReadonlyArray<HoldDraftLine>): Array<{ invoice_id: string; amount: number }> {
  return lines.filter((l) => cents(l.amount) > 0).map((l) => ({ invoice_id: l.invoiceId, amount: usd(cents(l.amount)) }))
}

/** What the hold says under its totals, before it is made. */
export function holdFootWords(check: { depositedYmd: string | null; bankDayYmd: string | null } | null): string {
  const expected = check ? heldCheckExpectedYmd(check) : null
  const when = !check
    ? 'A check in the drawer starts no clock. It counts once it is deposited and the bank has made it good.'
    : expected
      ? `That is ${day(expected)}, once the bank has posted it.`
      : 'That is the day the bank makes it good.'
  return `Nothing counts until the check clears. ${when} The bills stay open.`
}

// ---------- Which checks the Dashboard offers ----------

/**
 * A live hold in the drawer that a new deposit is the check of (piece 6): the same amount to the cent, and the
 * same number when both carry one. Null with none, or with two that could be it.
 */
export function drawerHoldFor<H extends HeldCheckRow>(check: Pick<BankCheck, 'amount' | 'checkNumber'>, holds: ReadonlyArray<H>): H | null {
  const key = checkNumberKey(check.checkNumber)
  const mine = holds.filter((h) => !h.ended_at && !h.mercury_transaction_id && cents(h.check_amount) === cents(check.amount) && (!key || !checkNumberKey(h.check_number) || checkNumberKey(h.check_number) === key))
  return mine.length === 1 ? mine[0]! : null
}

/**
 * The bank's check deposits a person may still hold: not failed, its count day not yet come, with no live hold
 * and no money applied from it. A check past its day with nothing applied is Accounts Receivable's to match, as
 * today. Newest first.
 */
export function checksToHold(checks: ReadonlyArray<BankCheck>, holds: ReadonlyArray<Pick<HeldCheckRow, 'mercury_transaction_id' | 'ended_at'>>, appliedIds: ReadonlySet<string>, todayYmd: string): BankCheck[] {
  const held = new Set(holds.filter((h) => !h.ended_at && h.mercury_transaction_id).map((h) => h.mercury_transaction_id as string))
  return checks
    .filter((c) => {
      const status = (c.status ?? '').trim().toLowerCase()
      if (status === 'failed' || status === 'cancelled' || held.has(c.id) || appliedIds.has(c.id)) return false
      const counts = heldCheckCountYmd(c)
      return !counts || counts > todayYmd
    })
    .sort((a, b) => b.depositedYmd.localeCompare(a.depositedYmd) || b.id.localeCompare(a.id))
}

/** A check nobody has held, as the Dashboard says it: what it is, and the day the bank makes it good. */
export function checkAtBankWords(check: BankCheck, payerName: string | null, todayYmd: string): string {
  const number = check.checkNumber ? `, check ${val('way', check.checkNumber)}` : ''
  const from = (payerName ?? '').trim() ? `, from ${val('who', (payerName ?? '').trim())}` : ''
  const expected = heldCheckExpectedYmd(check)
  const when = !expected
    ? 'The bank has not named its day.'
    : expected < todayYmd && !check.postedYmd
      ? `The bank named ${day(expected)} and has not posted it.`
      : check.bankDayYmd
        ? `The bank says it clears ${day(expected)}.`
        : `Its seven days end ${day(expected)}.`
  return `${money(check.amount)}${number}${from}. ${when}`
}

// ---------- What each screen says of a hold ----------

/** How a sentence names a held check: *check 1184*, or *the check*. */
export function heldCheckName(hold: Pick<HeldCheckRow, 'check_number'>): string {
  return checkName(hold.check_number)
}

/** The chip a held bill wears: *check 1184 at the bank · clears Dec 2*. '' once the hold has ended. */
export function heldCheckChip(hold: Pick<HeldCheckRow, 'check_number'>, standing: HeldCheckStanding): string {
  const name = heldCheckName(hold)
  switch (standing.state) {
    case 'at_bank':
    case 'due':
      return standing.countYmd ? `${name} at the bank · clears ${formatYmdMonthDay(standing.countYmd)}` : `${name} at the bank`
    case 'late':
      return `${name} late at the bank`
    case 'in_drawer':
    case 'unread':
      return `${name} in the drawer`
    case 'counted_in_part':
      return `${name} cleared · this bill was left`
    default:
      return ''
  }
}

/** What Payoffs says on a lien whose bills a live check is held for. Null once the hold has ended, or counted this line. */
export function heldCheckPayoffWords(hold: Pick<HeldCheckRow, 'check_number'>, standing: HeldCheckStanding): string | null {
  const It = val('way', upper(heldCheckName(hold)))
  switch (standing.state) {
    case 'at_bank':
    case 'due':
      return standing.countYmd ? `${It} is at the bank. It clears ${day(standing.countYmd)}. The release waits for it.` : `${It} is at the bank. The release waits for it.`
    case 'late':
      return `${It} is late at the bank. The release waits for it.`
    case 'in_drawer':
      return `${It} is in the drawer. The release waits for it.`
    case 'unread':
      return `${It} is back in the drawer. The release waits for it.`
    default:
      return null
  }
}

/**
 * The live held checks as Payoffs reads them: by job, what the check holds for the job's bills that is not yet
 * counted, and the sentence that says where the check is. A job with two live checks says the older one's.
 */
export function heldByJobForPayoffs(
  holds: ReadonlyArray<HeldCheckRow>,
  lines: ReadonlyArray<Pick<HeldCheckLineRow, 'held_check_id' | 'job_id' | 'amount' | 'counted_at'>>,
  bank: ReadonlyArray<BankCheck>,
  todayYmd: string,
): Record<string, { amount: number; say: string }> {
  const bankById = new Map(bank.map((b) => [b.id, b]))
  const out: Record<string, { amount: number; say: string }> = {}
  for (const hold of [...holds].sort((a, b) => a.held_at.localeCompare(b.held_at))) {
    const mine = lines.filter((l) => l.held_check_id === hold.id)
    const standing = heldCheckStanding(hold, mine, hold.mercury_transaction_id ? (bankById.get(hold.mercury_transaction_id) ?? null) : null, todayYmd)
    const say = heldCheckPayoffWords(hold, standing)
    if (!say) continue
    for (const l of mine) {
      if (l.counted_at) continue
      const had = out[l.job_id]
      out[l.job_id] = { amount: usd(cents(had?.amount) + cents(l.amount)), say: had?.say ?? say }
    }
  }
  return out
}

export type HeldCheckLineTone = 'green' | 'amber' | 'red' | 'blue'

/** One hold as the Dashboard says it. `press` is the one press the line offers, or null. */
export type HeldCheckLine = {
  tone: HeldCheckLineTone
  head: string
  say: string
  foot: string | null
  press: 'release' | 'let_go' | 'case' | 'open' | null
}

export type HeldCheckLineInput = {
  hold: HeldCheckRow
  lines: ReadonlyArray<Pick<HeldCheckLineRow, 'amount' | 'counted_at' | 'left_reason' | 'job_id'>>
  standing: HeldCheckStanding
  /** How many of the lines' jobs have a filed lien on record. */
  liens: number
  todayYmd: string
}

/**
 * What the Dashboard says of one hold, or null when it has nothing to say: a check quietly at the bank is Money
 * in's line, and old news leaves after `HELD_CHECK_NEWS_DAYS`.
 */
export function heldCheckLine(input: HeldCheckLineInput): HeldCheckLine | null {
  const { hold, lines, standing, liens, todayYmd } = input
  const name = heldCheckName(hold)
  const It = val('way', upper(name))
  const n = lines.length
  const bills = `${val('count', String(n))} ${bill(n)}`
  const amount = money(Number(hold.check_amount) || 0)
  const fresh = (ymd: string | null): boolean => Boolean(ymd) && ymdAddDays(ymd!, HELD_CHECK_NEWS_DAYS) >= todayYmd
  switch (standing.state) {
    case 'counted': {
      if (!fresh(standing.countYmd)) return null
      const posted = standing.postedYmd ? `The bank posted it ${day(standing.postedYmd)}. ` : ''
      const onRecord = liens ? ` ${val('count', String(liens))} ${lien(liens)} ${liens === 1 ? 'is' : 'are'} paid and still on record.` : ''
      return { tone: 'green', head: `${It} cleared.`, say: `${posted}It is counted on ${bills}, ${amount}, dated ${day(standing.countYmd)}.${onRecord}`, foot: 'Nobody pressed anything. The bills were chosen when the check was held.', press: liens ? 'release' : null }
    }
    case 'counted_in_part': {
      const left = lines.filter((l) => !l.counted_at)
      const why = [...new Set(left.map((l) => (l.left_reason ?? '').trim()).filter(Boolean))]
      return { tone: 'amber', head: `${It} cleared, and ${val('count', String(left.length))} ${bill(left.length)} ${left.length === 1 ? 'was' : 'were'} left.`, say: why.length ? `${why.join('. ')}.` : 'A line no longer fits its bill.', foot: 'The rest is counted. Open the hold to see what was left.', press: 'open' }
    }
    case 'late':
      return { tone: 'amber', head: `${It} is late at the bank.`, say: `The bank named ${day(standing.countYmd)}. That day has come and the bank has not posted the check. Nothing is counted.`, foot: 'The hold stands. A check the bank posts late counts the day it posts.', press: 'open' }
    case 'unread':
      return { tone: 'amber', head: `The bank could not read ${val('way', name)}.`, say: 'It never reached the payer’s bank. It is back in the drawer. Deposit it again.', foot: `The hold stands for its ${bills}. Pair it with the new deposit of ${amount} when the bank shows it.`, press: 'let_go' }
    case 'came_back': {
      const endedYmd = ymdOf(hold.ended_at)
      if (!standing.live && !fresh(endedYmd)) return null
      const reason = (standing.bankReason ?? '').trim().replace(/[.\s]+$/, '')
      const posted = standing.postedYmd ? `The bank posted it ${day(standing.postedYmd)} and took it back. ` : ''
      return { tone: 'red', head: reason ? `${It} came back: ${val('way', reason.toLowerCase())}.` : `${It} came back.`, say: `${posted}It was never counted, so nothing has to be undone. ${bills} ${n === 1 ? 'is' : 'are'} open again.`, foot: liens ? `${val('count', String(liens))} ${lien(liens)} ${liens === 1 ? 'stays' : 'stay'} on record.` : null, press: 'case' }
    }
    case 'in_drawer':
      if (!standing.askDeposit) return null
      return { tone: 'amber', head: `${It} is in the drawer.`, say: `It is held for ${bills}. Deposit it, and it counts once the bank has made it good.`, foot: null, press: 'open' }
    default:
      return null
  }
}

// ---------- What the Dashboard's card draws ----------

/** Everything the Dashboard's held checks and the hold read, as of `todayYmd`. */
export type HeldCheckFacts = {
  holds: HeldCheckRow[]
  lines: HeldCheckLineRow[]
  /** The bank's check deposits of the last sixty days, and any older one a hold names. */
  bank: BankCheck[]
  /** The bank's name for each deposit's payer, by the deposit's id. Rarely the customer's own name. */
  bankPayer: Record<string, string>
  /** The deposits a person may still hold. */
  toHold: BankCheck[]
  /** The sent bills that still owe, less what live holds keep. Empty when there is no check to hold and no live hold. */
  bills: HeldCheckOpenBill[]
  /** Each job a line names, as the screens label it. */
  jobLabel: Record<string, string>
  /** The jobs with a filed lien on record. */
  lienedJobIds: ReadonlyArray<string>
  todayYmd: string
}

/** One check at the bank that nobody has held, with what it fits. */
export type HeldCheckOffer = { check: BankCheck; fit: HeldCheckFitAnswer; drawerHold: HeldCheckRow | null; payerName: string | null }
/** One hold the card has something to say about. */
export type HeldCheckSaid = { hold: HeldCheckRow; lines: HeldCheckLineRow[]; standing: HeldCheckStanding; line: HeldCheckLine }

/** What the card draws, worked out from what was read. */
export function heldChecksView(facts: HeldCheckFacts): { offers: HeldCheckOffer[]; said: HeldCheckSaid[] } {
  const liened = new Set(facts.lienedJobIds)
  const bankById = new Map(facts.bank.map((b) => [b.id, b]))
  const offers = facts.toHold.map((check) => {
    const drawerHold = drawerHoldFor(check, facts.holds)
    const fit = drawerHold ? { fit: null, ways: 0 } : heldCheckFit({ amount: check.amount, payerName: facts.bankPayer[check.id] ?? null }, facts.bills)
    return { check, fit, drawerHold, payerName: fit.fit?.payerName || drawerHold?.payer_name || null }
  })
  const said: HeldCheckSaid[] = []
  for (const hold of facts.holds) {
    const lines = facts.lines.filter((l) => l.held_check_id === hold.id)
    const standing = heldCheckStanding(hold, lines, hold.mercury_transaction_id ? (bankById.get(hold.mercury_transaction_id) ?? null) : null, facts.todayYmd)
    const line = heldCheckLine({ hold, lines, standing, liens: new Set(lines.map((l) => l.job_id).filter((id) => liened.has(id))).size, todayYmd: facts.todayYmd })
    if (line) said.push({ hold, lines, standing, line })
  }
  return { offers, said }
}

// ---------- What Needs you says ----------

/** What one press of the Needs you line does. `all` opens the Checks card, where every check has its own presses. */
export type HeldCheckDoorAct = 'hold' | 'choose' | 'pair' | 'see' | 'else' | 'release' | 'let_go' | 'case' | 'open' | 'all'

/**
 * The Needs you line for held checks (punch list #437, piece 3). One line, however many checks: one check says
 * itself and carries its own press, and more than one says how many and opens the Checks card. The same card
 * sits inside Money in, so the two doors show the same checks.
 */
export type HeldChecksNeedsYouLine = {
  count: number
  tone: HeldCheckLineTone
  /** Plain words, for Walk the list, a fold's summary and a trail chip. */
  title: string
  detail: string
  /** The detail with each value marked (`valuesInPlace.ts`), for the Cards view. */
  shown: string
  /** The count at the row's right. '' for one check, whose words say its amount. */
  figure: string
  press: { act: HeldCheckDoorAct; label: string }
  links: ReadonlyArray<{ act: 'see' | 'else'; label: string }>
  /** The bank row the presses work on, when the line speaks for one check nobody has held. */
  checkId: string | null
  /** The hold the presses work on, when the line speaks for one hold. */
  holdId: string | null
}

const SAID_PRESS: Record<NonNullable<HeldCheckLine['press']>, { act: HeldCheckDoorAct; label: string }> = {
  release: { act: 'release', label: HELD_CHECK_WORDS.release },
  let_go: { act: 'let_go', label: HELD_CHECK_WORDS.letGo },
  case: { act: 'case', label: HELD_CHECK_WORDS.openCase },
  open: { act: 'open', label: HELD_CHECK_WORDS.seeHold },
}

/**
 * Needs you's line, or null when no check needs anyone. A hold with news and no press, a check that cleared with
 * no lien to release, needs nobody: it stays on the Checks card and is left out here.
 */
export function heldChecksNeedsYou(view: { offers: ReadonlyArray<HeldCheckOffer>; said: ReadonlyArray<HeldCheckSaid> }, todayYmd: string): HeldChecksNeedsYouLine | null {
  const said = view.said.filter((s) => s.line.press != null)
  const count = view.offers.length + said.length
  if (count === 0) return null
  if (count > 1) {
    const toHold = view.offers.length
    const answered = said.length
    const parts: string[] = []
    if (toHold > 0) parts.push(`${val('count', String(toHold))} at the bank with no hold.`)
    if (answered > 0) parts.push(`${val('count', String(answered))} the bank has answered.`)
    const shown = parts.join(' ')
    const tone: HeldCheckLineTone = said.some((s) => s.line.tone === 'red') ? 'red' : 'amber'
    return { count, tone, title: `${count} checks to look at`, detail: plainSentence(shown), shown, figure: String(count), press: { act: 'all', label: HELD_CHECK_WORDS.seeAll }, links: [], checkId: null, holdId: null }
  }
  const one = said[0]
  if (one) {
    const shown = one.line.say
    return { count, tone: one.line.tone, title: plainSentence(one.line.head), detail: plainSentence(shown), shown, figure: '', press: SAID_PRESS[one.line.press!], links: [], checkId: null, holdId: one.hold.id }
  }
  const offer = view.offers[0]!
  const atBank = checkAtBankWords(offer.check, offer.payerName, todayYmd)
  const base = { count, tone: 'amber' as const, title: HELD_CHECK_WORDS.atBank, figure: '', checkId: offer.check.id, holdId: null }
  if (offer.drawerHold) {
    const shown = `${atBank} It is ${val('way', heldCheckName(offer.drawerHold))}, held in the drawer for its bills.`
    return { ...base, detail: plainSentence(shown), shown, press: { act: 'pair', label: HELD_CHECK_WORDS.pair }, links: [] }
  }
  const shown = `${atBank} ${heldCheckFitWords(offer.fit)}`
  if (!offer.fit.fit) return { ...base, detail: plainSentence(shown), shown, press: { act: 'choose', label: HELD_CHECK_WORDS.choose }, links: [] }
  return {
    ...base,
    detail: plainSentence(shown),
    shown,
    press: { act: 'hold', label: holdFitLabel(offer.fit.fit.bills.length) },
    links: [
      { act: 'see', label: HELD_CHECK_WORDS.seeBills },
      { act: 'else', label: HELD_CHECK_WORDS.somethingElse },
    ],
  }
}

/** The bills the hold lists: the ones with something placed, then the ones the words typed find, else the fit's payer's. */
export function holdWindowBills(bills: ReadonlyArray<HeldCheckOpenBill>, placed: ReadonlySet<string>, payerKey: string | null, query: string): HeldCheckOpenBill[] {
  const q = query.trim().toLowerCase()
  const hit = (b: HeldCheckOpenBill): boolean => (q ? [b.jobNumber, b.jobName, b.payerName, b.place ?? ''].some((s) => s.toLowerCase().includes(q)) : payerKey != null && b.payerKey === payerKey)
  const shown = bills.filter((b) => placed.has(b.invoiceId) || hit(b))
  const rank = (b: HeldCheckOpenBill): number => (placed.has(b.invoiceId) ? 0 : 1)
  return shown.sort((a, b) => rank(a) - rank(b) || Number(b.liened) - Number(a.liened) || a.jobNumber.localeCompare(b.jobNumber) || (a.sentYmd ?? '').localeCompare(b.sentYmd ?? '')).slice(0, 60)
}
