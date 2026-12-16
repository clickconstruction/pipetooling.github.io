import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { todayYmdInAppTz, ymdAddDays, startOfYmdInAppTzMs } from '../../utils/dateUtils'
import { logParams, type CallFilters, type CallRecord, type Attention, type FieldStatus } from './phoneReview'

const db: SupabaseClient = supabase
export function fetchCalls(filters: CallFilters, after?: CallRecord) {
  return withSupabaseRetry<CallRecord[]>(() => db.rpc('quo_call_log', { p_filter: logParams(filters, after) }), 'search the call log')
}
export function fetchAttention(jobId?: string, contactId?: string, week = false) {
  const since = week ? new Date(startOfYmdInAppTzMs(ymdAddDays(todayYmdInAppTz(), -6))).toISOString() : null
  return withSupabaseRetry<Attention>(
    () => db.rpc('quo_attention', { p_job: jobId ?? null, p_contact: contactId ?? null, p_since: since }),
    'read calls and failed texts',
  )
}
export function fieldCallback(jobId: string, ask: boolean) {
  return withSupabaseRetry<FieldStatus>(
    () => db.rpc('quo_field_callback', { p_job: jobId, p_ask: ask }),
    'check the office callback',
    ask ? { maxRetries: 0 } : {},
  )
}

// A read only. contact_for_channel would create a new contact on a miss.
export async function lookupCaller(raw: string) {
  const key = raw.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  if (key.length < 7) throw new Error('Enter the whole phone number.')
  const channels = await withSupabaseRetry(
    () => supabase.from('contact_channels').select('contact_id').eq('kind', 'phone').eq('key', key),
    'find this number',
  )
  const ids = [...new Set((channels ?? []).map((c) => c.contact_id))]
  return Promise.all(
    ids.map(async (id) => ({
      id,
      name: await withSupabaseRetry(() => supabase.rpc('contact_display_name', { p_contact_id: id }), 'read the caller name'),
    })),
  )
}
