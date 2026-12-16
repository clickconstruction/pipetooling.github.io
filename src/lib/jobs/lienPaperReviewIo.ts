import { supabase } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import type { LienAffidavitFields } from '../jobsDocuments/lienAffidavitFieldsType'
import { swornPaper, type PaperFacts } from './lienPaperReview'

export async function checkPaper(jobId: string, fields: LienAffidavitFields) {
  const facts = await withSupabaseRetry(() => supabase.rpc('lien_paper_check' as never, { p_job: jobId, p_paper: swornPaper(fields) } as never), 'check affidavit evidence') as PaperFacts | null
  if (!facts?.token || !Array.isArray(facts.notices)) throw new Error('Could not check the affidavit. Refresh the job.')
  return facts
}

export async function recordReview(jobId: string, fields: LienAffidavitFields, token: string, scope: string, reason: string) {
  await withSupabaseRetry(() => supabase.rpc('record_lien_paper_review' as never, { p_job: jobId, p_paper: swornPaper(fields), p_token: token, p_scope: scope, p_reason: reason } as never), 'record affidavit review')
}

export async function requireReviewed(jobId: string, fields: LienAffidavitFields) {
  const facts = await checkPaper(jobId, fields)
  if (!facts.current || facts.filed) throw new Error('Open the affidavit and review work dates and mailed copies again.')
}

export async function reviewedOnly<T extends { jobId: string; label?: string; fields: LienAffidavitFields }>(papers: T[], warn: (text: string) => void) {
  const ready: T[] = []
  for (const p of papers) {
    try {
      await requireReviewed(p.jobId, p.fields)
      ready.push(p)
    } catch (error) {
      warn((p.label || p.jobId) + ' · ' + formatErrorMessage(error, 'Review work dates and mailed copies.'))
    }
  }
  return ready
}
