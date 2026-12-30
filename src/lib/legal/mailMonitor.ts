import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

export type Data = Record<string, unknown>
type Watch = {
  source: string
  job_id: string
  since: string
  enabled: boolean
  due: string
  checked?: string
  fault?: string
  late: boolean
  partial: boolean
  busy: boolean
  saved: number
}
type Match = {
  source: string
  job_id: string
  ref: string
  sender: string
  subject: string
  snippet: string
  reason: string
  state: 'pending' | 'failed' | 'requested' | 'dismissed'
}
export type Coverage = {
  matter_id: string
  sources: string[]
  jobs: string[]
  payer_key: string
  available: string[]
  unavailable: number
  watches: Watch[]
  matches: Match[]
  total: number
  related: { id: string; name: string; linked: boolean }[]
  files: { key: string; count: number; imported: string }[]
}
export type Inventory = {
  total: number
  bytes: number
  missing: number
  items: {
    id: string
    job_id: string
    subject: string
    source: string
    bytes: number
    copies: number
    hidden: boolean
    filed: boolean
    missing: boolean
  }[]
}
export type Watchlist = {
  cases: { case_count: number; matter_id: string; payer_name: string; enabled: number; alerts: number; waiting: number; saved: number }[]
}
export type Decision = 'watch' | 'match' | 'visibility' | 'link' | 'merge'
export type Preview = {
  plan_hash: string
  inventory?: { id: string; title: string; job_id: string; kind: string; files: number }[]
  new?: number
  duplicates?: number
}
export async function deskRequest<T>(matter: string, action: string, input: Data = {}) {
  const write = action.startsWith('apply_')
  const payload = action === 'get_matter_watchlist' ? input : { ...input, matter_id: matter }
  const data = await withSupabaseRetry<unknown>(
    () => (supabase as unknown as SupabaseClient).rpc('legal_desk_operations', { p_action: action, p_input: payload }),
    'private archive operations',
    { maxRetries: write ? 0 : 1 },
  )
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Check access.')
  const out = data as Data
  if (out.error || (matter && out.matter_id !== matter)) throw new Error('Check current scope.')
  if (write || action.startsWith('plan_')) {
    if (
      out.applied !== write ||
      !out.plan_hash ||
      out.audience !== 'matter_owner_only' ||
      [out.source_writes, out.released_to_firm, out.notifications, out.billing_changed, out.job_visible].some(
        (flag) => flag !== false,
      )
    )
      throw new Error('Check private plan.')
  }
  return data as T
}
export function readableSize(bytes: number) {
  return bytes < 1024
    ? bytes + ' B'
    : bytes < 1048576
      ? (bytes / 1024).toFixed(1) + ' KB'
      : (bytes / 1048576).toFixed(2) + ' MB'
}
