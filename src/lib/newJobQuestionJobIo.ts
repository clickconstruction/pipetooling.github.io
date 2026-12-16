/**
 * The one read behind `newJobQuestionJob`: the trade of the job a question after Create Job asks
 * about. Row policy decides who reads it, and a refusal, an empty answer or a lost signal all
 * come back as `undefined`, so the question still opens and writes the number alone.
 */
import { supabase } from './supabase'
import type { NewJobTrade } from './newJobQuestionJob'

export async function readNewJobTrade(jobId: string): Promise<NewJobTrade> {
  try {
    const { data, error } = await supabase.from('jobs_ledger').select('service_type_id').eq('id', jobId).maybeSingle()
    if (error || !data) return undefined
    return (data as { service_type_id: string | null }).service_type_id ?? null
  } catch {
    return undefined
  }
}
