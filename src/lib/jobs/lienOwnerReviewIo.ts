import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { ownerReviewWords, type OwnerReview } from './lienOwnerReview'
import type { ConfirmDialogOptions } from '../confirmDialogPress'

export async function readOwnerReviews(jobs: { id: string; ownerReview?: OwnerReview | null }[]) {
  if (!jobs.length) return
  const rows = await withSupabaseRetry(() => supabase.rpc('lien_owner_reviews_for_jobs' as never, { p_jobs: jobs.map(j => j.id) } as never), 'read owner reviews')
    .catch(() => null) as Record<string, OwnerReview | null> | null
  for (const job of jobs) job.ownerReview = rows?.[job.id] ?? null
}

export async function readOwnerReview(jobId: string): Promise<OwnerReview | null> {
  return await withSupabaseRetry(() => supabase.rpc('lien_owner_review' as never, { p_job_id: jobId } as never), 'read property for review') as OwnerReview | null
}

/** An affirmative answer binds exactly the values in this window. A stale window fails on the server. */
export async function reviewLienOwner(jobId: string, ask: (opts: ConfirmDialogOptions) => Promise<boolean>): Promise<boolean> {
  const review = await readOwnerReview(jobId)
  if (!review?.complete) throw new Error('Fill in the job address, property address, parcel, owner and mailing address before confirming.')
  if (!await ask({ title: 'Do the owner and parcel match this job?', message: ownerReviewWords(review.snapshot), confirmLabel: 'Confirm owner and parcel', cancelLabel: 'Go back' })) return false
  await withSupabaseRetry(() => supabase.rpc('confirm_lien_owner' as never, { p_job_id: jobId, p_snapshot: review.snapshot } as never), 'confirm the reviewed property')
  return true
}
