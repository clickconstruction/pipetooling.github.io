/**
 * Whether a bill carries a change order (punch list #491, PR 8).
 *
 * A change order that goes on a job adds its lines to the job's Specific Work, and since
 * `jobs_ledger_fixtures.source_estimate_id` each of those lines remembers the change order it came from. A line
 * also names the bill it is on (`invoice_id`). So a change order's lines say where its money stands: on no bill,
 * on some, on a draft nobody sent, or billed.
 *
 * A change order put on a job before the lines remembered, or one made into a job of its own, has no such line.
 * That reads *unknown*, and the app claims nothing about a bill.
 *
 * Pure. The read is in `changeOrderBillingIo.ts`. What that read asks for and how its rows become a standing live
 * here (`CHANGE_ORDER_LINE_COLUMNS`, `changeOrderIdsOnJob`, `billingFromLineRows`), because the dev seat makes the
 * same read through its own door (finding 1080): one rule says which lines are read and what they mean.
 */
import { val } from '../valuesInPlace'

/** One Specific Work line a change order put on a job, with the bill it is on. */
export type ChangeOrderLineOnJob = {
  /** The line's id: the key the job's Bill tab ticks it by. */
  id: string
  /** The change order the line came from. */
  estimateId: string
  /** The bill the line is on, or null while it is on none. */
  bill: { id: string; sequenceOrder: number | null; status: string | null } | null
}

/** A bill as the list names it. */
export type ChangeOrderBillRef = {
  id: string
  /** "bill 2": its order on the job plus one, as the job's Bill tab names it. */
  name: string
  /** A draft is a bill nobody sent yet (`ready_to_bill`). */
  draft: boolean
  paid: boolean
}

export type ChangeOrderBilling =
  /** Its lines remember nothing, so the app cannot tell. */
  | { kind: 'unknown' }
  /** On the job and on no bill. */
  | { kind: 'open'; lineCount: number; openLineIds: string[] }
  /** Some lines are on a bill and some are not. */
  | { kind: 'part'; lineCount: number; openLineIds: string[]; bills: ChangeOrderBillRef[] }
  /** Every line is on a bill, and at least one of those bills is a draft nobody sent. */
  | { kind: 'draft'; lineCount: number; bills: ChangeOrderBillRef[] }
  /** Every line is on a bill that went out. */
  | { kind: 'billed'; lineCount: number; bills: ChangeOrderBillRef[]; paid: boolean }

export const BILLING_UNKNOWN: ChangeOrderBilling = { kind: 'unknown' }

/** "bill 2", or "a bill" when its order was not read. */
export function billName(sequenceOrder: number | null | undefined): string {
  return typeof sequenceOrder === 'number' && Number.isFinite(sequenceOrder) ? `bill ${sequenceOrder + 1}` : 'a bill'
}

function billRefs(lines: ReadonlyArray<ChangeOrderLineOnJob>): ChangeOrderBillRef[] {
  const byId = new Map<string, { ref: ChangeOrderBillRef; order: number }>()
  for (const line of lines) {
    if (!line.bill || byId.has(line.bill.id)) continue
    const order = typeof line.bill.sequenceOrder === 'number' ? line.bill.sequenceOrder : Number.MAX_SAFE_INTEGER
    byId.set(line.bill.id, { order, ref: { id: line.bill.id, name: billName(line.bill.sequenceOrder), draft: line.bill.status === 'ready_to_bill', paid: line.bill.status === 'paid' } })
  }
  return [...byId.values()].sort((a, b) => a.order - b.order).map((b) => b.ref)
}

/** Where one change order's money stands, from the lines it put on its job. */
export function changeOrderBilling(lines: ReadonlyArray<ChangeOrderLineOnJob>): ChangeOrderBilling {
  if (lines.length === 0) return BILLING_UNKNOWN
  const openLineIds = lines.filter((l) => !l.bill).map((l) => l.id)
  const bills = billRefs(lines)
  if (bills.length === 0) return { kind: 'open', lineCount: lines.length, openLineIds }
  if (openLineIds.length > 0) return { kind: 'part', lineCount: lines.length, openLineIds, bills }
  if (bills.some((b) => b.draft)) return { kind: 'draft', lineCount: lines.length, bills }
  return { kind: 'billed', lineCount: lines.length, bills, paid: bills.every((b) => b.paid) }
}

/** The table the lines live in. */
export const CHANGE_ORDER_LINE_TABLE = 'jobs_ledger_fixtures'

/** What the read asks of each line: its id, its change order and the bill it is on, by the line's own bill key. */
export const CHANGE_ORDER_LINE_COLUMNS = 'id, source_estimate_id, invoice_id, jobs_ledger_invoices!jobs_ledger_fixtures_invoice_id_fkey(id, sequence_order, status)'

/** The column the read filters on: the change order a line came from. */
export const CHANGE_ORDER_LINE_KEY = 'source_estimate_id'

/** One line as the read hands it over. */
export type ChangeOrderLineRow = {
  id: string
  source_estimate_id: string | null
  invoice_id: string | null
  jobs_ledger_invoices: { id: string; sequence_order: number | null; status: string | null } | null
}

/** The rows as the kernel reads them. A line whose bill could not be read still counts as on a bill. */
export function linesOnJobFromRows(rows: ReadonlyArray<ChangeOrderLineRow>): ChangeOrderLineOnJob[] {
  const out: ChangeOrderLineOnJob[] = []
  for (const row of rows) {
    if (!row.source_estimate_id) continue
    const bill = row.jobs_ledger_invoices
      ? { id: row.jobs_ledger_invoices.id, sequenceOrder: row.jobs_ledger_invoices.sequence_order, status: row.jobs_ledger_invoices.status }
      : row.invoice_id
        ? { id: row.invoice_id, sequenceOrder: null, status: null }
        : null
    out.push({ id: row.id, estimateId: row.source_estimate_id, bill })
  }
  return out
}

/**
 * The ids of the change orders whose lines are worth reading: signed and on a job. Give it `jobId` and it keeps
 * the ones on that job alone, as the job window asks, since only those have lines there.
 */
export function changeOrderIdsOnJob(rows: ReadonlyArray<{ id: string; status: string | null; job_ledger_id: string | null }>, jobId?: string | null): string[] {
  const ids = rows.filter((r) => r.status === 'customer_accepted' && r.job_ledger_id && (!jobId || r.job_ledger_id === jobId)).map((r) => r.id)
  return [...new Set(ids)]
}

/** Every change order's standing, by its id. A change order with no line is left out and reads unknown. */
export function billingByChangeOrder(lines: ReadonlyArray<ChangeOrderLineOnJob>): Record<string, ChangeOrderBilling> {
  const byEstimate = new Map<string, ChangeOrderLineOnJob[]>()
  for (const line of lines) {
    const held = byEstimate.get(line.estimateId)
    if (held) held.push(line)
    else byEstimate.set(line.estimateId, [line])
  }
  const out: Record<string, ChangeOrderBilling> = {}
  for (const [estimateId, held] of byEstimate) out[estimateId] = changeOrderBilling(held)
  return out
}

/** The standings straight from the rows of the read. */
export function billingFromLineRows(rows: ReadonlyArray<ChangeOrderLineRow>): Record<string, ChangeOrderBilling> {
  return billingByChangeOrder(linesOnJobFromRows(rows))
}

/** "bill 2", "bills 2 and 3", "bills 1, 2 and 4": each name marked as a value. */
export function billsWords(bills: ReadonlyArray<ChangeOrderBillRef>): string {
  const numbered = bills.filter((b) => b.name !== 'a bill')
  if (numbered.length !== bills.length || bills.length === 0) return bills.length > 1 ? `${bills.length} bills` : 'a bill'
  if (numbered.length === 1) return val('bill', numbered[0]!.name)
  const numbers = numbered.map((b) => b.name.replace(/^bill /, ''))
  return `bills ${val('bill', `${numbers.slice(0, -1).join(', ')} and ${numbers[numbers.length - 1]}`)}`
}

/** The words after the state word on a row that is on a job: "not billed yet", "1 of 3 lines on bill 2". */
export function billingDetailWords(billing: ChangeOrderBilling): string {
  switch (billing.kind) {
    case 'unknown':
      return ''
    case 'open':
      return 'not billed yet'
    case 'part': {
      const on = billing.lineCount - billing.openLineIds.length
      return `${val('count', `${on} of ${billing.lineCount}`)} lines on ${billsWords(billing.bills)}`
    }
    case 'draft':
      return `on ${billsWords(billing.bills)}, not sent yet`
    case 'billed':
      return billing.paid ? `on ${billsWords(billing.bills)} · paid` : `on ${billsWords(billing.bills)}`
  }
}

/** What the status window's last step says. */
export function billingStepWords(billing: ChangeOrderBilling): string {
  switch (billing.kind) {
    case 'unknown':
      return 'The app cannot tell whether a bill carries it. It went on the job before a line remembered its change order. Look on the Bill tab of the job.'
    case 'open':
      return billing.lineCount === 1 ? 'Its line is on no bill yet.' : `Its ${val('count', String(billing.lineCount))} lines are on no bill yet.`
    case 'part': {
      const left = billing.openLineIds.length
      return `${billingDetailWords(billing)}. ${left === 1 ? '1 line is' : `${left} lines are`} on no bill yet.`
    }
    case 'draft':
      return `Its lines are on ${billsWords(billing.bills)}, and that bill has not gone to the customer.`
    case 'billed':
      return billing.paid ? `Its lines are on ${billsWords(billing.bills)}, and the customer paid.` : `Its lines are on ${billsWords(billing.bills)}.`
  }
}

/** The lines **Bill it** ticks on the job's Bill tab: the ones on no bill. */
export function billItLineIds(billing: ChangeOrderBilling | null | undefined): string[] {
  return billing && (billing.kind === 'open' || billing.kind === 'part') ? billing.openLineIds : []
}

/** The press that opens the bill or bills a change order is on: "Open bill 2", "Open the bills". */
export function openBillLabel(billing: ChangeOrderBilling): string {
  if (billing.kind !== 'draft' && billing.kind !== 'billed') return 'Open the job'
  const only = billing.bills.length === 1 ? billing.bills[0]! : null
  return only && only.name !== 'a bill' ? `Open ${only.name}` : 'Open the bills'
}
