/**
 * A job's change orders (punch list #491, PR 4): the list the job window draws, and the job's money line.
 *
 * A change order is an `estimates` row of kind `change_order`. Until the typed job column lands (PR 7 of the
 * train) a row can point at a job three ways: `job_ledger_id` once it is on the job, the bid the job came from
 * (`bid_id`), and the field wizard's marker (`field_write_up.job.id`). This kernel takes every row those three
 * reads found, keeps the ones that are this job's, and answers the list and the sum.
 *
 * On a job the sum starts from the job's own total, so *Now* is the figure Specific Work shows. *Contract* is
 * that total less the change orders already on the job. A signed change order that is not on the job yet has
 * moved no line, so it stands apart in amber and is not part of *Now*.
 *
 * Pure. The rows come from `jobChangeOrdersIo.ts`.
 */
import { contractChangeOrders, type ContractChangeOrderLine, type ContractChangeOrderRow, type ContractChangeOrders } from './contractChangeOrders'

/** A change order as the job's read hands it over: the list's row, and the other two ways it names a job. */
export type JobChangeOrderReadRow = ContractChangeOrderRow & {
  bid_id: string | null
  /** The field wizard's marker (`estimates.field_write_up`), null on a change order the office wrote. */
  field_write_up: unknown
}

/** The job the list is drawn for. */
export type JobChangeOrdersJob = {
  id: string
  /** The bid the job came from, or null. */
  bidId: string | null
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v != null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

/** The job the field wizard wrote a change order for, read off its marker. Null when the row has none. */
export function fieldWriteUpJobId(marker: unknown): string | null {
  const job = asRecord(asRecord(marker)?.job)
  return job && typeof job.id === 'string' && job.id !== '' ? job.id : null
}

/**
 * Whether a change order is this job's. The surest fact decides: a change order that is on a job is that
 * job's alone, one the wizard wrote for a job is that job's, and only a row that names no job follows its bid.
 */
export function changeOrderIsOnJob(row: Pick<JobChangeOrderReadRow, 'job_ledger_id' | 'bid_id' | 'field_write_up'>, job: JobChangeOrdersJob): boolean {
  if (row.job_ledger_id) return row.job_ledger_id === job.id
  const written = fieldWriteUpJobId(row.field_write_up)
  if (written) return written === job.id
  return job.bidId !== null && row.bid_id === job.bidId
}

/** The job's sum. Every figure is in cents. */
export type JobChangeOrderMoney = {
  /** The job's total less the change orders on it, or null while the total is unknown. */
  contractCents: number | null
  onJobCents: number
  onJobCount: number
  /** The job's own total: the figure Specific Work shows. */
  nowCents: number | null
  /** Signed by the customer and not on the job yet. */
  signedCents: number
  signedCount: number
  waitingCents: number
  waitingCount: number
}

export type JobChangeOrders = {
  /** The job's rows, in the shape `ContractChangeOrdersCard` draws. */
  list: ContractChangeOrders
  money: JobChangeOrderMoney
}

/** The job window has no form to write a change order again in, so a declined row offers no press there. */
function pressOnJob(line: ContractChangeOrderLine): ContractChangeOrderLine {
  return line.press?.kind === 'write_again' ? { ...line, press: null } : line
}

/**
 * The job's list and sum. `rows` are every change order the three reads found, in any order and with
 * repeats. Each keeps the number it has on its contract, so a row reads *CO 2* here as it does on Bids.
 */
export function jobChangeOrders(input: {
  job: JobChangeOrdersJob
  rows: ReadonlyArray<JobChangeOrderReadRow>
  /** The job's total in cents, or null while the window does not know it. */
  jobTotalCents: number | null
  now?: Date
}): JobChangeOrders {
  const byId = new Map<string, JobChangeOrderReadRow>()
  for (const row of input.rows) if (!byId.has(row.id)) byId.set(row.id, row)
  const all = [...byId.values()]
  const mine = new Set(all.filter((r) => changeOrderIsOnJob(r, input.job)).map((r) => r.id))

  // Numbered across the whole contract, then cut to this job.
  const whole = contractChangeOrders({ bid: {}, rows: all, now: input.now })
  const lines = whole.lines.filter((l) => l.row !== null && mine.has(l.row.id)).map(pressOnJob)
  const groups = whole.groups.map((g) => ({ ...g, lines: lines.filter((l) => l.group === g.group) })).filter((g) => g.lines.length > 0)

  const cents = (state: ContractChangeOrderLine['state']) => lines.filter((l) => l.state === state).reduce((sum, l) => sum + (l.netCents ?? 0), 0)
  const count = (state: ContractChangeOrderLine['state']) => lines.filter((l) => l.state === state).length
  const nowCents = input.jobTotalCents === null ? null : Math.round(input.jobTotalCents)
  const onJobCents = cents('on_job')
  const money: JobChangeOrderMoney = {
    contractCents: nowCents === null ? null : nowCents - onJobCents,
    onJobCents,
    onJobCount: count('on_job'),
    nowCents,
    signedCents: cents('signed'),
    signedCount: count('signed'),
    waitingCents: cents('sent'),
    waitingCount: count('sent'),
  }

  return {
    list: {
      lines,
      groups,
      savedCount: lines.length,
      // The card's own sum is not drawn on a job. It is kept in step for a reader that asks for it.
      sum: {
        originalCents: money.contractCents,
        signedCents: money.onJobCents,
        signedCount: money.onJobCount,
        nowCents: money.nowCents,
        waitingCents: money.waitingCents,
        waitingCount: money.waitingCount,
      },
    },
    money,
  }
}

/** One line of the job's money line. `ours` is amber: a move the job's people still owe. */
export type JobMoneyLine = { key: string; label: string; cents: number | null; signed?: boolean; total?: boolean; tone?: 'ours' | 'quiet' }

/** A job with no change order that is signed, on the job or out for signature has no money line to draw. */
export function jobHasMoneyLine(money: JobChangeOrderMoney): boolean {
  return money.onJobCount + money.signedCount + money.waitingCount > 0
}

/** The job's money line, one fact a line, in the order it adds up. The last two show only when they hold something. */
export function jobMoneyLines(money: JobChangeOrderMoney): JobMoneyLine[] {
  const lines: JobMoneyLine[] = [
    { key: 'contract', label: 'Contract', cents: money.contractCents },
    { key: 'on_job', label: `Change orders on the job (${money.onJobCount})`, cents: money.onJobCents, signed: true },
    { key: 'now', label: 'Now', cents: money.nowCents, total: true },
  ]
  if (money.signedCount > 0) lines.push({ key: 'signed', label: `Signed, not on the job (${money.signedCount})`, cents: money.signedCents, signed: true, tone: 'ours' })
  if (money.waitingCount > 0) lines.push({ key: 'waiting', label: `Waiting on the customer (${money.waitingCount})`, cents: money.waitingCents, signed: true, tone: 'quiet' })
  return lines
}

/** Where a new change order for this job is written: its bid's Change Order tab, or Estimates when the job has no bid. */
export function newChangeOrderHref(bidId: string | null): string {
  return bidId ? `/bids?tab=change-order&bidId=${encodeURIComponent(bidId)}` : '/estimates'
}
