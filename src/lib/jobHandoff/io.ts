import { supabase } from '../supabase'
import { withSupabaseRetry, type SupabaseClientResult } from '../../utils/errorHandling'
import type { Change, JobRow, Detail, Summary } from './model'

// Local signatures until the normal post-migration type refresh.
type HandoffRpc = {
  rpc(name: 'job_handoff' | 'estimator_jobs', params: Record<string, unknown>): PromiseLike<SupabaseClientResult<unknown>>
}
const db = supabase as unknown as HandoffRpc
export async function loadJobs(query: string, history: boolean, offset: number, filters: URLSearchParams) {
  return (await withSupabaseRetry(
    () =>
      db.rpc('estimator_jobs', {
        p_query: query,
        p_history: history,
        p_offset: offset,
        p_bid: filters.get('bid'),
        p_customer: filters.get('customer'),
        p_development: filters.get('development'),
      }),
    'load your jobs',
  )) as JobRow[]
}
export async function readHandoff(id: string, estimator: true): Promise<Detail | null>
export async function readHandoff(id: string, estimator: false): Promise<Summary | null>
export async function readHandoff(id: string, estimator: boolean) {
  const result = (await withSupabaseRetry(() => db.rpc('job_handoff', { p_job: id }), 'load job handoff')) as
    | Summary
    | Detail
    | null
  if (estimator && result && (!('id' in result) || result.id !== id)) return null
  return result
}
export async function writeHandoff(id: string, change: Change, request: string) {
  const { action, ...args } = change
  const result = (await withSupabaseRetry(
    () => db.rpc('job_handoff', { p_job: id, p_action: action, p_data: { ...args, request } }),
    'save job handoff',
    { maxRetries: 1 },
  )) as { ok: boolean } | null
  if (!result?.ok) throw new Error('This job changed or is unavailable. Refresh before trying again.')
}
export async function revealEntry(id: string, revision: string) {
  const r = (await withSupabaseRetry(
    () => db.rpc('job_handoff', { p_job: id, p_action: 'reveal', p_data: { revision, request: crypto.randomUUID() } }),
    'read site access',
    { maxRetries: 0 },
  )) as { value?: string } | null
  if (!r?.value) throw new Error('Access unavailable')
  return r.value
}
