import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { JOB_STEPPER_ORDER } from './jobStatusStepper'
import type { ResolutionPreview, ResolutionAction, Process } from './collectionsResolution'

// The migration lands before the client. Generated signatures follow in the linked types PR.
const db = supabase as unknown as SupabaseClient
export async function previewResolution(jobId: string) {
  const data = (await withSupabaseRetry(
    () => db.rpc('job_collections_resolution', { p_job_id: jobId, p_action: 'preview' }),
    'Review Collections',
  )) as ResolutionPreview | null
  if (
    !data ||
    data.id !== jobId ||
    !JOB_STEPPER_ORDER.includes(data.status) ||
    !Array.isArray(data.invoices) ||
    !Array.isArray(data.payments)
  ) {
    throw new Error('Refresh the job to review its bills.')
  }
  return data
}

export async function applyResolution(job: ResolutionPreview, action: ResolutionAction, note: string) {
  const result = (await withSupabaseRetry(
    () =>
      db.rpc('job_collections_resolution', {
        p_job_id: job.id,
        p_action: action,
        p_expected: job,
        p_note: note.trim() || null,
      }),
    'Change Collections',
    { maxRetries: 0 },
  )) as { ok?: boolean; error?: string; process?: Process | null } | null
  if (!result?.ok) throw new Error(result?.error || 'Refresh the job to check its Collections status.')
  return action === 'queue' ? 'queue' : (result.process ?? null)
}
