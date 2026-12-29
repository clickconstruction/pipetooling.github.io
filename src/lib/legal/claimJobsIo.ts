import { supabase } from '../supabase'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ClaimListing, ClaimPlan } from './claimJobs'

// Keep the literal call visible to the deploy check while types await the linked migration.
async function claimRequest(args: { p_action: 'list' | 'plan' | 'apply'; p_input: Record<string, unknown> }) {
  const db = supabase as unknown as SupabaseClient
  const { data, error } = await db.rpc('legal_claim_jobs', args)
  if (error) throw new Error(error.message)
  return data as Record<string, unknown> | null
}

export async function findClaimJobs(term: string) {
  const { data, error } = await supabase.rpc('search_jobs_ledger', { search_text: term, include_billing_only: true })
  if (error) throw error
  return data ?? []
}
export async function readClaimJobs(id: string) {
  const data = await claimRequest({ p_action: 'list', p_input: { job_id: id } })
  if (!data?.revision || !Array.isArray(data.jobs) || !data.jobs.some(j => j.id === id)) throw new Error('Reload the job list.')
  return data as ClaimListing
}
export async function reviewClaimJobs(id: string, input: { claim_ids: string[]; evidence_ids: string[]; revision: string }) {
  const data = await claimRequest({ p_action: 'plan', p_input: { ...input, job_id: id } })
  if (!data?.plan_hash) throw new Error('Review the jobs again.')
  const plan = data as ClaimPlan
  return {
    plan,
    apply: async (payer: string) => {
      const result = await claimRequest({
        p_action: 'apply', p_input: { ...input, job_id: id, plan_hash: plan.plan_hash },
      })
      if (result?.applied !== true || result.payer_key !== payer) {
        throw new Error('Could not confirm the change. Reload the case before retrying.')
      }
    },
  }
}
