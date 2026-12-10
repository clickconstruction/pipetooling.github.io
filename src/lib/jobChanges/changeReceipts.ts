/**
 * The receipt of a change on a job (punch list #494, PR 3). The owner's pick of 2026-12-08: without a receipt the app
 * could say it sent a change and never that it reached anyone. One row of `job_change_receipts` is kept for each
 * person a change was for: the words they were told, what became of the push, and when they pressed **I saw it**.
 *
 * This file is the two ends of that row. `changeReceiptRows` is what the sender keeps, from the pushes it built and
 * what became of each person. `changeReceiptFromRow` is how a screen reads one back, and it reads the row as an
 * unknown, since the table is younger than the generated types. Pure, with no Deno call and no browser global, so the
 * edge can copy it beside the kernels it reads.
 *
 * A change on a GC project also reaches the project's own people, who are on no job (its superintendents, its project
 * manager, the person who asked the RFI). Their row names the project and no job: `projectChangeReceiptRows` writes
 * it, and a screen reads it back with `jobId` null.
 */
import type { JobChangeKind } from './changePushWords'

/** What became of one person's push. */
export type ReceiptPush = 'sent' | 'held' | 'no_device' | 'papers_owed'

export const RECEIPT_PUSHES: readonly ReceiptPush[] = ['sent', 'held', 'no_device', 'papers_owed']
export const RECEIPT_KINDS: readonly JobChangeKind[] = ['change_order_signed', 'rfi_answered', 'day_moved']

/** One row as the sender writes it. `told_at`, `seen_at` and the id are the table's. */
export interface ChangeReceiptRow {
  /** The job the change is on; null on a row kept for one of a GC project's own people. */
  job_id: string | null
  /** The GC project, on a row with no job. A job's row leaves the key out, as it always has. */
  project_id?: string
  change_kind: JobChangeKind
  change_id: string
  user_id: string
  title: string
  body: string
  push: ReceiptPush
}

/** Who the send reached and who it did not, as `notifyJobChange` answers it. */
export interface ChangeSendOutcome {
  sent: ReadonlyArray<string>
  held: ReadonlyArray<string>
  noDevice: ReadonlyArray<string>
  papersOwed: ReadonlyArray<string>
}

/** The words one set of people was pushed: a `JobChangePush`, of which only these are kept. */
export interface ChangeReceiptPushWords {
  userIds: ReadonlyArray<string>
  title: string
  body: string
}

/**
 * What became of one person's push. A paper owed comes first, since that person was never sent to. A person on no
 * list had no device that took it: the sender answers nothing else for them.
 */
export function receiptPushFor(userId: string, outcome: ChangeSendOutcome): ReceiptPush {
  if (outcome.papersOwed.includes(userId)) return 'papers_owed'
  if (outcome.sent.includes(userId)) return 'sent'
  if (outcome.held.includes(userId)) return 'held'
  return 'no_device'
}

/**
 * The rows one change keeps: one for each person a push was built for, with the words of their own push. A person in
 * two pushes keeps the first. A push with no title, a change with no id and a job with no id keep nothing.
 */
export function changeReceiptRows(
  jobId: string,
  change: { kind: JobChangeKind; changeId: string },
  pushes: ReadonlyArray<ChangeReceiptPushWords>,
  outcome: ChangeSendOutcome,
): ChangeReceiptRow[] {
  const job = (jobId ?? '').trim()
  if (!job) return []
  return receiptRows({ job_id: job }, change, pushes, outcome)
}

/**
 * The rows one change on a GC project keeps for the project's own people, who are on no job: the same rows, naming
 * the project. A project with no id keeps nothing.
 */
export function projectChangeReceiptRows(
  projectId: string,
  change: { kind: JobChangeKind; changeId: string },
  pushes: ReadonlyArray<ChangeReceiptPushWords>,
  outcome: ChangeSendOutcome,
): ChangeReceiptRow[] {
  const project = (projectId ?? '').trim()
  if (!project) return []
  return receiptRows({ job_id: null, project_id: project }, change, pushes, outcome)
}

function receiptRows(
  home: Pick<ChangeReceiptRow, 'job_id' | 'project_id'>,
  change: { kind: JobChangeKind; changeId: string },
  pushes: ReadonlyArray<ChangeReceiptPushWords>,
  outcome: ChangeSendOutcome,
): ChangeReceiptRow[] {
  const changeId = (change.changeId ?? '').trim()
  if (!changeId) return []
  const rows: ChangeReceiptRow[] = []
  const kept = new Set<string>()
  for (const push of pushes) {
    const title = (push.title ?? '').trim()
    if (!title) continue
    for (const userId of push.userIds) {
      if (!userId || kept.has(userId)) continue
      kept.add(userId)
      rows.push({ ...home, change_kind: change.kind, change_id: changeId, user_id: userId, title, body: (push.body ?? '').trim(), push: receiptPushFor(userId, outcome) })
    }
  }
  return rows
}

/** One receipt as a screen reads it. */
export interface ChangeReceipt {
  id: string
  /** The job the change is on; null for a change on a GC project told to one of the project's own people. */
  jobId: string | null
  changeKind: JobChangeKind
  changeId: string
  userId: string
  title: string
  body: string
  /** The instant the person was told, as the table stamped it. */
  toldAt: string
  push: ReceiptPush
  /** The instant of **I saw it**; null until the press. */
  seenAt: string | null
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/**
 * A `job_change_receipts` row as a receipt; null for a row that is missing a part every screen needs. A row whose
 * `job_id` is null is a GC project's (the table holds a row to a job or a project), and reads with `jobId` null. A
 * row with no `job_id` at all was read without it, and is left out.
 */
export function changeReceiptFromRow(row: unknown): ChangeReceipt | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null
  const r = row as Record<string, unknown>
  const id = text(r.id)
  const jobId = r.job_id === null ? null : text(r.job_id)
  const changeId = text(r.change_id)
  const userId = text(r.user_id)
  const title = text(r.title)
  const toldAt = text(r.told_at)
  const changeKind = RECEIPT_KINDS.find((k) => k === r.change_kind)
  const push = RECEIPT_PUSHES.find((p) => p === r.push)
  if (!id || jobId === '' || !changeId || !userId || !title || !toldAt || !changeKind || !push) return null
  return { id, jobId, changeKind, changeId, userId, title, body: text(r.body), toldAt, push, seenAt: text(r.seen_at) || null }
}

/** Rows as receipts, the unreadable ones left out. */
export function changeReceiptsFromRows(rows: ReadonlyArray<unknown> | null | undefined): ChangeReceipt[] {
  const out: ChangeReceipt[] = []
  for (const row of rows ?? []) {
    const receipt = changeReceiptFromRow(row)
    if (receipt) out.push(receipt)
  }
  return out
}

/** The columns a screen selects, in one place so the read and the reader agree. */
export const CHANGE_RECEIPT_COLUMNS = 'id, job_id, change_kind, change_id, user_id, title, body, told_at, push, seen_at'
