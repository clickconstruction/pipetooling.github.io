import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import { useOptionalAuth } from './useAuth'
import {
  canReadDecisions,
  comparisons,
  type DecisionInput,
  type DecisionSummary,
  type PriceDecision,
} from '../lib/bids/priceDecisions'
import type { ShadowRunRow } from '../lib/bids/shadowStory'

// The generated client follows the database push. Keep the schema boundary here.
const db = supabase as unknown as SupabaseClient
export type HistoryBid = {
  id: string
  bid_number: string | null
  bid_date_sent: string | null
  bid_value: number | string | null
  twin_source_bid_id?: string | null
}
export async function savePriceDecision(input: DecisionInput) {
  const row = await withSupabaseRetry(
    () => db.from('bid_price_decisions').insert(input).select('*').single(),
    'Save pricing strategy',
    { maxRetries: 0 },
  )
  if (!row) throw Error('Missing save receipt')
  return row as PriceDecision
}
export async function decisionsForBid(id: string) {
  const rows = await withSupabaseRetry(
    () => db.from('bid_price_decisions').select('*').eq('bid_id', id).order('recorded_at', { ascending: false }),
    'Read pricing strategy',
  )
  return (rows ?? []) as PriceDecision[]
}

type NoteInput = { bid_id: string; send_id: string | null; sent_on: string; sent_value: number | null; body: string }
export type EstimateNote = NoteInput & { id: string; recorded_at: string }
export async function addEstimateNote(input: NoteInput) {
  const row = await withSupabaseRetry(
    () => db.from('bid_estimate_followups').insert(input).select('*').single(),
    'Save private follow-up',
    { maxRetries: 0 },
  )
  if (!row) throw Error('Missing save receipt')
  return row as EstimateNote
}
export async function historyForBid(bid: HistoryBid) {
  const [sends, effort, robots, notes] = await Promise.allSettled([
    withSupabaseRetry(
      () =>
        supabase
          .from('bid_version_sends')
          .select('id,bid_version_id,round_label,sent_on,created_at,value,is_alternate')
          .eq('bid_id', bid.id)
          .order('sent_on', { ascending: false }),
      'Read submissions',
    ),
    withSupabaseRetry(
      () => supabase.from('bid_best_efforts').select('recorded_at,value').eq('bid_id', bid.id).maybeSingle(),
      'Read independent estimate',
    ),
    withSupabaseRetry(() => db.rpc('list_shadow_runs'), 'Read robot comparisons'),
    withSupabaseRetry(
      () =>
        db.from('bid_estimate_followups').select('*').eq('bid_id', bid.id).order('recorded_at', { ascending: false }),
      'Read follow-up notes',
    ),
  ])
  const best = effort.status === 'fulfilled' ? (effort.value as { recorded_at: string; value: number } | null) : null
  return {
    notes: notes.status === 'fulfilled' ? ((notes.value ?? []) as EstimateNote[]) : null,
    partial: [sends, effort, robots, notes].some((r) => r.status === 'rejected'),
    sends: sends.status === 'fulfilled' ? (sends.value ?? []) : [],
    best,
    robots:
      robots.status === 'fulfilled'
        ? comparisons((robots.value ?? []) as ShadowRunRow[], bid, !!best || !!bid.bid_date_sent)
        : [],
  }
}

// Load only classification fields for the research view. No notes or names leave the bid view.
export function useStrategyIndex() {
  const auth = useOptionalAuth()
  const allowed = canReadDecisions(auth?.role)
  const [index, setIndex] = useState<Map<string, DecisionSummary[]> | null>()
  useEffect(() => {
    if (!allowed) return
    let cancelled = false
    async function read() {
      const map = new Map<string, DecisionSummary[]>()
      for (let from = 0; !cancelled; from += 500) {
        const part = await withSupabaseRetry(
          () =>
            db
              .from('bid_price_decisions')
              .select('bid_id,previous_sent_on,strategy,recorded_at,target_amount')
              .order('recorded_at', { ascending: false })
              .order('id')
              .range(from, from + 499),
          'Read pricing strategies',
        )
        const batch = (part ?? []) as DecisionSummary[]
        for (const item of batch) {
          const list = map.get(item.bid_id) ?? []
          list.push(item)
          map.set(item.bid_id, list)
        }
        if (batch.length < 500) break
      }
      if (!cancelled) setIndex(map)
    }
    void read().catch(() => {
      if (!cancelled) setIndex(null)
    })
    return () => {
      cancelled = true
    }
  }, [allowed, auth?.user?.id])
  return allowed ? index : undefined
}
