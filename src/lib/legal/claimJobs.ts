import type { JobWithDetails } from '../../types/jobWithDetails'
import type { LegalMatterRow } from './legalMatters'
import { payerForJob } from './legalPacket'

export type ClaimRole = 'claim' | 'evidence' | 'exclude'
export type JobChoice = {
  id: string
  number: string | null
  name: string | null
  address: string | null
  status: string
  balance: number
  preserved: boolean
  given_up: boolean
  collections: boolean
  role: ClaimRole
}
export type ClaimListing = {
  payer_key: string
  payer_name: string
  matter_id: string | null
  stage: string
  manual: boolean
  start_archive: boolean
  revision: string
  jobs: JobChoice[]
}
export type ClaimPlan = { claim_ids: string[]; evidence_ids: string[]; added_ids: string[]; balance: number; plan_hash: string }
export type Roles = Record<string, ClaimRole>

export function claimChoices(list: ClaimListing, roles: Roles) {
  const jobs = list.jobs.map(j => ({ ...j, choice: roles[j.id] ?? j.role }))
  const claim = jobs.filter(j => j.choice === 'claim')
  const evidence = jobs.filter(j => j.choice === 'evidence')
  const changed = jobs.filter(j => j.choice !== j.role)
  const money = (items: JobChoice[]) => items.reduce((sum, j) => sum + Math.round(j.balance * 100), 0) / 100
  return {
    jobs, claim, evidence, changed, before: money(jobs.filter(j => j.role === 'claim')), after: money(claim),
    input: { revision: list.revision, claim_ids: claim.map(j => j.id), evidence_ids: evidence.map(j => j.id) },
  }
}

export function matchesReview(choices: ReturnType<typeof claimChoices>, plan: ClaimPlan) {
  const same = (a: string[], b: string[]) => Array.isArray(b) && a.length === b.length && a.every(id => b.includes(id))
  return same(choices.input.claim_ids, plan.claim_ids) && same(choices.input.evidence_ids, plan.evidence_ids)
    && choices.after === plan.balance && same(choices.jobs.filter(j => !j.preserved && j.choice !== 'exclude').map(j => j.id), plan.added_ids)
}

// An explicit claim replaces automatic grouping for its payer only. Never show
// a partial claim, or fall back to automatically adding excluded jobs on error.
export function claimAccounts(collections: JobWithDetails[], givenUp: JobWithDetails[], matters: LegalMatterRow[], extra: JobWithDetails[]) {
  const manual = matters.filter(m => m.claim_job_ids != null)
  const payers = new Set(manual.map(m => m.payer_key))
  const automatic = (j: JobWithDetails) => !payers.has(payerForJob(j).key)
  const byId = new Map([...extra, ...collections, ...givenUp].map(j => [j.id, j]))
  const active = collections.filter(j => automatic(j) && j.collections_process !== 'lien')
  const missing: string[] = []
  for (const m of manual) {
    const rows = [...new Set(m.claim_job_ids)].map(id => byId.get(id))
      .filter((j): j is JobWithDetails => !j?.uncollectible_at && !!j && payerForJob(j).key === m.payer_key)
    if (!rows.length || rows.length !== m.claim_job_ids?.length) missing.push(m.payer_name)
    else active.push(...rows)
  }
  return { active, givenUp: givenUp.filter(automatic), missing }
}
