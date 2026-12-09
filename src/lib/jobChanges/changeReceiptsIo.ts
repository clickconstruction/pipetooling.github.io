/**
 * The reads and the one write of a change's receipts (punch list #494, PR 3). A person reads their own rows of
 * `job_change_receipts`, on one job or on every job, and stamps **I saw it** on one of them. The client is handed in,
 * so the tests run these over a canned one. The trigger on the table sets the time of the press and keeps the first,
 * so the time sent here is only a sign that the person pressed.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { CHANGE_RECEIPT_COLUMNS, changeReceiptsFromRows, type ChangeReceipt } from './changeReceipts'

type Db = SupabaseClient<Database>

/** The most rows one read takes: a person's newest changes, which is all a screen holds. */
export const MY_CHANGES_LIMIT = 60

/** A person's own receipts, the newest first: on one job, or on every job with no job given. Throws what the read refused. */
export async function readMyChangeReceipts(db: Db, userId: string, jobId?: string | null): Promise<ChangeReceipt[]> {
  const rows = await withSupabaseRetry(async () => {
    let q = db.from('job_change_receipts').select(CHANGE_RECEIPT_COLUMNS).eq('user_id', userId)
    if (jobId) q = q.eq('job_id', jobId)
    return q.order('told_at', { ascending: false }).limit(MY_CHANGES_LIMIT)
  }, 'job changes: my receipts')
  return changeReceiptsFromRows(rows as unknown[] | null)
}

/** A person's receipts not yet seen, on every job: what the Job Mode card counts. Throws what the read refused. */
export async function readMyUnseenChangeReceipts(db: Db, userId: string): Promise<ChangeReceipt[]> {
  const rows = await withSupabaseRetry(
    async () => db.from('job_change_receipts').select(CHANGE_RECEIPT_COLUMNS).eq('user_id', userId).is('seen_at', null).order('told_at', { ascending: false }).limit(MY_CHANGES_LIMIT),
    'job changes: my unseen receipts',
  )
  return changeReceiptsFromRows(rows as unknown[] | null)
}

/**
 * **I saw it** on one receipt. Answers the time the table kept, which is the first press's. Throws what the write
 * refused, and throws when no row took the stamp: the row is not this person's, or its job is shut to them.
 */
export async function markChangeSeen(db: Db, receiptId: string, nowIso: string = new Date().toISOString()): Promise<string> {
  const rows = await withSupabaseRetry(async () => db.from('job_change_receipts').update({ seen_at: nowIso }).eq('id', receiptId).select('id, seen_at'), 'job changes: I saw it')
  const seenAt = Array.isArray(rows) ? rows[0]?.seen_at : null
  if (!seenAt) throw new Error('That change is not yours to mark. Reload the page and try again.')
  return seenAt
}
