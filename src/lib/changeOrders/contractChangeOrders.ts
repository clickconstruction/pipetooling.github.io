/**
 * A contract's change orders as one list (punch list #491).
 *
 * A change order is an `estimates` row of kind `change_order`. This kernel takes the rows of one contract and
 * answers what every place that draws them needs: each row's number on the contract, where it stands on the
 * path (written, sent, signed, on the job, billed), whose move it is, its one next press, and the sum (the
 * contract, the signed change orders, the price now, and what still waits on the customer).
 *
 * Pure. The rows come from `src/lib/bidDocuments/changeOrderContractIo.ts`. The Bids tab is the first place that draws the list.
 * Since a Specific Work line remembers the change order it came from (PR 8), a row on a job says where its
 * money stands: not billed yet, part on a bill, on a draft nobody sent, or billed. A change order put on a job
 * before the lines remembered has no such line, so its path stops at *On the job* and the last step says so.
 */
import { val } from '../valuesInPlace'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort, todayYmdInAppTz, ymdDaysBetween } from '../../utils/dateUtils'
import { changeOrderDocDisplayTitle, parseEstimateChangeOrderFields } from '../estimateChangeOrder'
import { originalContractCents } from '../bidDocuments/changeOrderContract'
import { notOnJobWords } from './changeOrderOnJob'
import { BILLING_UNKNOWN, billingDetailWords, billingStepWords, openBillLabel, type ChangeOrderBilling } from './changeOrderBilling'

/** One change order as the list reads it off `estimates`. */
export type ContractChangeOrderRow = {
  id: string
  estimate_number: number
  title: string | null
  status: string | null
  total_cents: number | null
  created_at: string | null
  sent_at: string | null
  acceptor_consented_at: string | null
  acceptor_printed_name: string | null
  customer_email: string | null
  job_ledger_id: string | null
  change_order_fields: unknown
  customer_attachment_url: string | null
  line_items_snapshot?: unknown
  /** The name of the person who wrote it, when the read could find one. */
  created_by_name?: string | null
}

/** A form typed on this device and not saved yet: it shows as a row of its own. */
export type DeviceChangeOrderDraft = {
  /** What is typed in Detailed Description of the Change. */
  description: string
  /** The net the form reads, or null while it holds no readable figure. */
  netCents: number | null
  /** When the device last kept the form, or '' when it is not keeping it. */
  savedAt: string
}

export type ChangeOrderState = 'device' | 'draft' | 'sent' | 'signed' | 'on_job' | 'billed' | 'declined' | 'replaced'

/** A step's look on the path: done (green), our move (amber), the customer's (blue), stopped (red), or ahead. */
export type ChangeOrderStepTone = 'done' | 'ours' | 'theirs' | 'dead' | 'ahead'

export type ChangeOrderGroup = 'you' | 'customer' | 'done'

export type ChangeOrderPressKind = 'keep_writing' | 'finish_and_send' | 'remind' | 'put_on_job' | 'bill_it' | 'open_bill' | 'write_again'

export type ChangeOrderPress = { kind: ChangeOrderPressKind; label: string }

export type ContractChangeOrderLine = {
  key: string
  /** The saved row, or null for the form kept on this device. */
  row: ContractChangeOrderRow | null
  /** Its number on the contract, in the order the change orders were written. */
  number: number
  what: string
  state: ChangeOrderState
  stateWord: string
  /** The words after the state word, values marked with `val`. '' when there is nothing more to say. */
  detail: string
  /** The five steps of the path, in order. */
  path: ChangeOrderStepTone[]
  group: ChangeOrderGroup
  press: ChangeOrderPress | null
  netCents: number | null
  /** Days the change adds or removes, or null when it changes none or states none. */
  days: number | null
  finalCopyUrl: string | null
  /** The one job a signed change order goes on in one press, as its door reads ("JP2231"), or null. */
  jobWords: string | null
  /**
   * Where its money stands once it is on a job, from the lines it put there. Null on a row that is on no job, and
   * while the lines were not read: the row then says nothing about a bill.
   */
  billing: ChangeOrderBilling | null
}

export type ContractChangeOrderSum = {
  originalCents: number | null
  signedCents: number
  signedCount: number
  /** The contract and its signed change orders, or null while the contract's price is unknown. */
  nowCents: number | null
  waitingCents: number
  waitingCount: number
}

export type ContractChangeOrders = {
  lines: ContractChangeOrderLine[]
  groups: Array<{ group: ChangeOrderGroup; label: string; lines: ContractChangeOrderLine[] }>
  sum: ContractChangeOrderSum
  /** Saved change orders alone, without the form kept on this device. */
  savedCount: number
}

export const CHANGE_ORDER_STEP_LABELS = ['Written', 'Sent', 'Signed', 'On the job', 'Billed'] as const

const GROUP_LABELS: Record<ChangeOrderGroup, string> = { you: 'Needs you', customer: 'Waiting on the customer', done: 'Done' }

const PRESS: Record<ChangeOrderPressKind, ChangeOrderPress> = {
  keep_writing: { kind: 'keep_writing', label: 'Keep writing' },
  finish_and_send: { kind: 'finish_and_send', label: 'Finish and send' },
  remind: { kind: 'remind', label: 'Remind' },
  put_on_job: { kind: 'put_on_job', label: 'Put on job' },
  bill_it: { kind: 'bill_it', label: 'Bill it' },
  open_bill: { kind: 'open_bill', label: 'Open the bills' },
  write_again: { kind: 'write_again', label: 'Write it again' },
}

const STATE_WORDS: Record<ChangeOrderState, string> = {
  device: 'On this device',
  draft: 'Draft',
  sent: 'Sent',
  signed: 'Signed',
  on_job: 'On the job',
  billed: 'Billed',
  declined: 'Declined',
  replaced: 'Replaced',
}

const PATHS: Record<ChangeOrderState, ChangeOrderStepTone[]> = {
  device: ['ours', 'ahead', 'ahead', 'ahead', 'ahead'],
  draft: ['ours', 'ahead', 'ahead', 'ahead', 'ahead'],
  sent: ['done', 'theirs', 'ahead', 'ahead', 'ahead'],
  signed: ['done', 'done', 'ours', 'ahead', 'ahead'],
  on_job: ['done', 'done', 'done', 'done', 'ahead'],
  billed: ['done', 'done', 'done', 'done', 'done'],
  declined: ['done', 'dead', 'ahead', 'ahead', 'ahead'],
  replaced: ['done', 'dead', 'ahead', 'ahead', 'ahead'],
}

const GROUPS: Record<ChangeOrderState, ChangeOrderGroup> = {
  device: 'you',
  draft: 'you',
  sent: 'customer',
  signed: 'you',
  on_job: 'done',
  billed: 'done',
  declined: 'done',
  replaced: 'done',
}

const PRESSES: Record<ChangeOrderState, ChangeOrderPress | null> = {
  device: PRESS.keep_writing,
  draft: PRESS.finish_and_send,
  sent: PRESS.remind,
  signed: PRESS.put_on_job,
  on_job: null,
  billed: null,
  declined: PRESS.write_again,
  replaced: null,
}

/** Where a saved change order stands. A status the app does not know reads as a draft. */
export function changeOrderState(row: Pick<ContractChangeOrderRow, 'status' | 'job_ledger_id'>): Exclude<ChangeOrderState, 'device' | 'billed'> {
  switch (row.status) {
    case 'sent':
      return 'sent'
    case 'customer_accepted':
      return row.job_ledger_id ? 'on_job' : 'signed'
    case 'declined':
      return 'declined'
    case 'superseded':
      return 'replaced'
    default:
      return 'draft'
  }
}

const WHAT_MAX = 90

function firstLine(text: string): string {
  const line = text.split('\n').map((l) => l.trim()).find((l) => l !== '') ?? ''
  return line.length > WHAT_MAX ? `${line.slice(0, WHAT_MAX - 1).trimEnd()}…` : line
}

/** What changed, in one line: the first line of the description, or the title when none is written. */
export function changeOrderWhat(row: Pick<ContractChangeOrderRow, 'title' | 'change_order_fields'>): string {
  const described = firstLine(parseEstimateChangeOrderFields(row.change_order_fields).description_of_change)
  if (described) return described
  const title = (row.title ?? '').trim()
  return title ? changeOrderDocDisplayTitle(title) : 'Change order'
}

/**
 * The days a change order adds or removes, read back from the schedule words the bridge wrote
 * (`Change in contract time: 5 days added`). Null when the words state no change in days.
 */
export function scheduleDaysFromText(text: string): number | null {
  const m = /^Change in contract time: (\d+) days? (added|removed)\s*$/m.exec(text)
  if (!m) return null
  const days = Number(m[1])
  if (!Number.isFinite(days) || days === 0) return null
  return m[2] === 'removed' ? -days : days
}

/** "+5 days", "−1 day". */
export function changeOrderDaysWords(days: number): string {
  const count = Math.abs(days)
  return `${days > 0 ? '+' : '−'}${count} ${count === 1 ? 'day' : 'days'}`
}

function day(iso: string | null | undefined): string | null {
  if (!iso) return null
  const ymd = calendarYmdInAppTzFromIso(iso)
  return ymd ? formatWorkDateYmdMonthDayShort(ymd) : null
}

/** A YYYY-MM-DD day as "Dec 15", or null when it is not one. */
function ymdDay(ymd: string | null | undefined): string | null {
  const t = (ymd ?? '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? formatWorkDateYmdMonthDayShort(t) : null
}

function waitedDays(iso: string | null, now: Date): number | null {
  if (!iso) return null
  const from = calendarYmdInAppTzFromIso(iso)
  if (!from) return null
  const days = ymdDaysBetween(from, todayYmdInAppTz(now))
  return days !== null && days > 0 ? days : null
}

function join(parts: Array<string | null>): string {
  return parts.filter((p): p is string => Boolean(p)).join(' · ')
}

function rowDetail(row: ContractChangeOrderRow, state: Exclude<ChangeOrderState, 'device'>, days: number | null, now: Date, jobWords: string | null, billing: ChangeOrderBilling | null): string {
  const daysPart = days !== null ? val('days', changeOrderDaysWords(days)) : null
  switch (state) {
    case 'draft': {
      const written = day(row.created_at)
      return join([written ? `written ${val('date', written)}` : null, daysPart])
    }
    case 'sent': {
      const sent = day(row.sent_at)
      const waited = waitedDays(row.sent_at, now)
      return join([sent ? val('date', sent) : null, waited !== null ? `waiting ${val('wait', `${waited} ${waited === 1 ? 'day' : 'days'}`)}` : null, daysPart])
    }
    case 'signed': {
      const signed = day(row.acceptor_consented_at)
      return join([signed ? val('date', signed) : null, notOnJobWords(jobWords), daysPart])
    }
    case 'on_job': {
      const signed = day(row.acceptor_consented_at)
      return join([signed ? `signed ${val('date', signed)}` : null, billing ? billingDetailWords(billing) || null : null, daysPart])
    }
    case 'billed':
      return join([billing ? billingDetailWords(billing) : null, daysPart])
    case 'declined':
      return ''
    case 'replaced':
      return 'by a newer copy'
  }
}

/** The press a row on a job carries: **Bill it** while lines are on no bill, then the door to its bill. */
function billPress(billing: ChangeOrderBilling | null): ChangeOrderPress | null {
  if (!billing || billing.kind === 'unknown') return null
  if (billing.kind === 'open' || billing.kind === 'part') return PRESS.bill_it
  return { kind: 'open_bill', label: openBillLabel(billing) }
}

function byWritten(a: ContractChangeOrderRow, b: ContractChangeOrderRow): number {
  const at = a.created_at ?? ''
  const bt = b.created_at ?? ''
  if (at !== bt) return at < bt ? -1 : 1
  return a.estimate_number - b.estimate_number
}

/** A device draft counts as a row only once something is typed in it. */
function deviceHasWords(device: DeviceChangeOrderDraft | null | undefined): device is DeviceChangeOrderDraft {
  return Boolean(device) && (device!.description.trim() !== '' || device!.netCents !== null || device!.savedAt !== '')
}

/**
 * The list. `rows` are every change order on the contract, in any order. `device` is the form kept on this
 * device, or null when it is untouched. `bid` gives the contract's price. `jobWords` names the one job made
 * from the bid, when there is exactly one: a signed row then says which job it is not on yet. `billing` is where
 * each change order's money stands, by its id, from the lines it put on its job (`changeOrderBilling.ts`). Leave it
 * out while those lines are not read: a row on a job then says nothing about a bill.
 *
 * A row on a job whose lines are on no bill, or on a draft nobody sent, needs a person: it moves up to *Needs
 * you* with **Bill it** or the door to its bill. Once every line is on a bill that went out it reads *Billed*.
 */
export function contractChangeOrders(input: {
  bid: { agreed_value?: number | string | null; bid_value?: number | string | null }
  rows: ReadonlyArray<ContractChangeOrderRow>
  device?: DeviceChangeOrderDraft | null
  jobWords?: string | null
  billing?: Readonly<Record<string, ChangeOrderBilling>> | null
  now?: Date
}): ContractChangeOrders {
  const now = input.now ?? new Date()
  const jobWords = (input.jobWords ?? '').trim() || null
  const ordered = [...input.rows].sort(byWritten)
  const lines: ContractChangeOrderLine[] = ordered.map((row, i) => {
    const onRow = changeOrderState(row)
    const billing = onRow === 'on_job' && input.billing ? (input.billing[row.id] ?? BILLING_UNKNOWN) : null
    const state: Exclude<ChangeOrderState, 'device'> = billing?.kind === 'billed' ? 'billed' : onRow
    // On a job and not billed yet, or on a draft nobody sent: the last step is ours.
    const owesBill = billing !== null && (billing.kind === 'open' || billing.kind === 'part' || billing.kind === 'draft')
    const days = scheduleDaysFromText(parseEstimateChangeOrderFields(row.change_order_fields).impact_on_schedule)
    return {
      key: row.id,
      row,
      number: i + 1,
      what: changeOrderWhat(row),
      state,
      stateWord: STATE_WORDS[state],
      detail: rowDetail(row, state, days, now, jobWords, billing),
      path: owesBill ? ['done', 'done', 'done', 'done', 'ours'] : PATHS[state],
      group: owesBill ? 'you' : GROUPS[state],
      press: billPress(billing) ?? PRESSES[state],
      netCents: row.total_cents === null ? null : Math.round(row.total_cents),
      days,
      finalCopyUrl: (row.customer_attachment_url ?? '').trim() || null,
      jobWords: state === 'signed' ? jobWords : null,
      billing,
    }
  })
  if (deviceHasWords(input.device)) {
    const kept = day(input.device.savedAt)
    lines.push({
      key: 'device',
      row: null,
      number: ordered.length + 1,
      what: firstLine(input.device.description) || 'A change order you started',
      state: 'device',
      stateWord: STATE_WORDS.device,
      detail: kept ? `kept ${val('date', kept)} · not saved yet` : 'not saved yet',
      path: PATHS.device,
      group: GROUPS.device,
      press: PRESSES.device,
      netCents: input.device.netCents,
      days: null,
      finalCopyUrl: null,
      jobWords: null,
      billing: null,
    })
  }

  const signed = ordered.filter((r) => r.status === 'customer_accepted')
  const waiting = ordered.filter((r) => r.status === 'sent')
  const cents = (rs: ContractChangeOrderRow[]) => rs.reduce((sum, r) => sum + Math.round(r.total_cents ?? 0), 0)
  const originalCents = originalContractCents(input.bid)
  const signedCents = cents(signed)
  const sum: ContractChangeOrderSum = {
    originalCents,
    signedCents,
    signedCount: signed.length,
    nowCents: originalCents === null ? null : originalCents + signedCents,
    waitingCents: cents(waiting),
    waitingCount: waiting.length,
  }

  const order: ChangeOrderGroup[] = ['you', 'customer', 'done']
  const groups = order
    .map((group) => ({ group, label: GROUP_LABELS[group], lines: lines.filter((l) => l.group === group) }))
    .filter((g) => g.lines.length > 0)

  return { lines, groups, sum, savedCount: ordered.length }
}

export type ContractSumLine = { label: string; cents: number | null; signed?: boolean; total?: boolean; quiet?: boolean }

/** The sum, one fact a line, in the order it adds up. The waiting line shows only when something waits. */
export function contractSumLines(sum: ContractChangeOrderSum): ContractSumLine[] {
  const lines: ContractSumLine[] = [
    { label: 'Contract', cents: sum.originalCents },
    { label: `Signed change orders (${sum.signedCount})`, cents: sum.signedCents, signed: true },
    { label: 'Now', cents: sum.nowCents, total: true },
  ]
  if (sum.waitingCount > 0) lines.push({ label: `Waiting on the customer (${sum.waitingCount})`, cents: sum.waitingCents, signed: true, quiet: true })
  return lines
}

/** One step of the status window. */
export type ChangeOrderStatusStep = {
  label: string
  tone: ChangeOrderStepTone
  /** The heading: the step's name, and whose move it is on the step the change order stands on. */
  heading: string
  /** What happened on the step, or what it will do, values marked with `val`. */
  detail: string
  /** The change order stands on this step, so it carries the row's one press. */
  current: boolean
}

const AHEAD: Record<(typeof CHANGE_ORDER_STEP_LABELS)[number], string> = {
  Written: '',
  Sent: 'Goes to the customer with a link to sign.',
  Signed: 'The customer signs on the link. Then it can go on the job.',
  'On the job': 'Adds its lines to the job and its amount to the job price.',
  Billed: 'Goes on a bill from the job.',
}

/**
 * The status window's steps for one line. A change order that was declined or replaced stops on that
 * step, so the steps after it are not drawn.
 */
export function changeOrderStatusSteps(line: ContractChangeOrderLine): ChangeOrderStatusStep[] {
  const row = line.row
  const fields = row ? parseEstimateChangeOrderFields(row.change_order_fields) : null
  const written = (() => {
    if (!row) return 'Kept on this device. It is not saved to the app yet.'
    const at = day(row.created_at)
    const by = (row.created_by_name ?? '').trim()
    return join([[at ? val('date', at) : null, by ? `by ${val('who', by)}` : null].filter(Boolean).join(' ') || null, `Est. ${val('number', String(row.estimate_number))}`])
  })()
  const sent = (() => {
    if (!row) return ''
    const at = day(row.sent_at)
    const to = (row.customer_email ?? '').trim()
    const respond = line.state === 'sent' ? ymdDay(fields?.response_requested_by) : null
    return join([[at ? val('date', at) : null, to ? `to ${val('who', to)}` : null].filter(Boolean).join(' ') || null, respond ? `respond by ${val('date', respond)}` : null])
  })()
  const signed = (() => {
    if (!row) return ''
    const at = day(row.acceptor_consented_at)
    const by = (row.acceptor_printed_name ?? '').trim()
    return join([[at ? val('date', at) : null, by ? `by ${val('who', by)}` : null].filter(Boolean).join(' ') || null, line.state === 'signed' ? `${notOnJobWords(line.jobWords)}, so no bill can carry it` : null])
  })()

  if (line.state === 'declined' || line.state === 'replaced') {
    const sentAt = row ? day(row.sent_at) : null
    return [
      { label: 'Written', tone: 'done', heading: 'Written', detail: written, current: false },
      {
        label: line.stateWord,
        tone: 'dead',
        heading: line.stateWord,
        detail: join([sentAt ? `Sent ${val('date', sentAt)}` : null, line.state === 'declined' ? 'the customer said no' : 'a newer copy took its place']),
        current: true,
      },
    ]
  }

  const happened = [written, sent, signed, 'Its lines are on the job.', '']
  const currentHeadings: Partial<Record<ChangeOrderState, string>> = {
    device: 'Written · needs you',
    draft: 'Written · needs you',
    sent: 'Sent · waiting on the customer',
    signed: 'Signed · needs you',
    on_job: line.billing?.kind === 'draft' ? 'On a bill nobody sent · needs you' : 'Not billed yet · needs you',
  }
  const currentIndex = line.path.findIndex((t) => t === 'ours' || t === 'theirs')
  return CHANGE_ORDER_STEP_LABELS.map((label, i) => {
    const tone = line.path[i] ?? 'ahead'
    const current = i === currentIndex
    let detail = tone === 'ahead' ? AHEAD[label] : (happened[i] ?? '')
    if (label === 'Billed' && line.billing) detail = billingStepWords(line.billing)
    else if (label === 'Billed' && line.state === 'on_job') detail = 'The app cannot tell yet whether a bill carries it. Look on the Bill tab of the job.'
    if (current && (line.state === 'draft' || line.state === 'device')) detail = join([detail, 'not sent yet'])
    return { label, tone, heading: current ? (currentHeadings[line.state] ?? label) : label, detail, current }
  })
}
