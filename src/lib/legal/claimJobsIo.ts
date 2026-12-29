import { supabase } from '../supabase'
import { legalRpcData } from './legalRpc'
import type { ClaimListing, ClaimPlan } from './claimJobs'

export async function findClaimJobs(term: string) {
  const { data, error } = await supabase.rpc('search_jobs_ledger', { search_text: term, include_billing_only: true })
  if (error) throw error
  return data ?? []
}
export async function readClaimJobs(id: string) {
  const { data, error } = await legalRpcData('legal_claim_jobs', { p_action: 'list', p_input: { job_id: id } })
  if (error || !data?.revision || !Array.isArray(data.jobs) || !data.jobs.some(j => j.id === id)) throw new Error(error || 'Reload the job list.')
  return data as ClaimListing
}
export async function reviewClaimJobs(id: string, input: { claim_ids: string[]; evidence_ids: string[]; revision: string }) {
  const { data, error } = await legalRpcData('legal_claim_jobs', { p_action: 'plan', p_input: { ...input, job_id: id } })
  if (error || !data?.plan_hash) throw new Error(error || 'Review the jobs again.')
  const plan = data as ClaimPlan
  return {
    plan,
    apply: async (payer: string) => {
      const result = await legalRpcData('legal_claim_jobs', {
        p_action: 'apply', p_input: { ...input, job_id: id, plan_hash: plan.plan_hash },
      })
      if (result.error || result.data?.applied !== true || result.data.payer_key !== payer) {
        throw new Error(result.error || 'Could not confirm the change. Reload the case before retrying.')
      }
    },
  }
}
