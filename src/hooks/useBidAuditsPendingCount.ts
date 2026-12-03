import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { countWorkablePendingAudits, pairTwinReferences, PENDING_PRICED_SELECT, PENDING_PRICED_TABLE, pendingPricedChunks, unpricedPendingBidIds } from '../lib/bids/bidAudits'
import { openEstimatorQuestions, type OpenQuestionShape } from '../lib/bids/standingRulings'
import { effectiveTwinQuestionKind } from '../../supabase/functions/_shared/twinQuestionKind'
import type { RobotBlocked } from '../lib/bids/robotSilence'

// bid_audits reaches the generated types only with the post-push gen-types run
// (BidRfiQueue pattern) — untyped view until then.
const auditDb = supabase as unknown as SupabaseClient

/**
 * Audits-tab gating (v2.2517): how many robot bids are awaiting a human audit, and
 * whether any audits exist at all (the tab shows whenever there is history, so a
 * just-finished audit doesn't make the tab vanish mid-session). Missing table —
 * client shipping ahead of the migration — reads as "no audits". Callers pass
 * `enabled = signed in && canWorkRobotAudits(role)` (v2.2920): the audience is
 * the bid_audits write set, so a role that can only read audits never sees the
 * door or the card.
 *
 * Two kinds of pending audit are NOT workable and don't count (v2.2553, v2.2796):
 * sealed shadows (the reference bid hasn't gone out — anchoring) and unpriced
 * audits (the robot opened the audit before pasting its counts into PipeTooling,
 * so there is nothing to judge). The pairing for the seal comes from
 * `bids.twin_source_bid_id` OR the shadow run row, so a pre-stamp shadow still seals.
 *
 * v2.4230 (punch list #63): `questions` rides along — the robots' open questions for the
 * estimator, counted by the one kernel the Audits panel and the Scoreboard read
 * (`openEstimatorQuestions`), so the Dashboard card can lead with the fifteen-minute item.
 */
const NO_BLOCKED: RobotBlocked = { count: 0, first: null }

export function useBidAuditsPendingCount(enabled: boolean): { pending: number; anyAudits: boolean; questions: number; plansAsks: RobotBlocked } {
  const [state, setState] = useState<{ pending: number; anyAudits: boolean; questions: number; plansAsks: RobotBlocked }>({ pending: 0, anyAudits: false, questions: 0, plansAsks: NO_BLOCKED })

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void (async () => {
      try {
        const { data, error } = await auditDb.from('bid_audits').select('status, bid_id').limit(200)
        if (error) throw new Error(error.message)
        if (cancelled) return
        const rows = (data ?? []) as Array<{ status: 'pending' | 'done' | 'digested'; bid_id: string }>
        const pendingIds = [...new Set(rows.filter((r) => r.status === 'pending').map((r) => r.bid_id))]
        let sealedBidIds = new Set<string>()
        let unpricedBidIds = new Set<string>()
        if (pendingIds.length) {
          try {
            const [twins, shadowRuns] = await Promise.all([
              auditDb.from('bids').select('id, bid_number, twin_source_bid_id').in('id', pendingIds).then((r) => (r.data ?? []) as Array<{ id: string; bid_number: string | null; twin_source_bid_id: string | null }>),
              // Staff read of shadow runs is the RPC (bid numbers; sealed money NULL) — the direct select is RLS-closed.
              auditDb.rpc('list_shadow_runs').then((r) => (r.data ?? []) as Array<{ shadow_bid_number: string | null; reference_bid_number: string | null; reference_sent_at: string | null }>),
            ])
            const pairing = pairTwinReferences(twins, shadowRuns)
            const refIds = [...new Set([...pairing.values()].map((k) => k.refId).filter((x): x is string => !!x))]
            const refs = refIds.length
              ? (((await auditDb.from('bids').select('id, bid_date_sent').in('id', refIds)).data ?? []) as Array<{ id: string; bid_date_sent: string | null }>)
              : []
            const unsentRefs = new Set(refs.filter((r) => !r.bid_date_sent).map((r) => r.id))
            sealedBidIds = new Set(
              [...pairing]
                .filter(([, key]) => (key.refId ? unsentRefs.has(key.refId) : key.refSentAt == null))
                .map(([twinId]) => twinId),
            )
          } catch {
            // Seal check is best-effort — fall back to the raw pending count.
          }
          try {
            // One read for all the pending bids, each with at most one of its count rows (v2.9274). It was one HEAD
            // count for each bid: 74 requests at once on every open of Bids and of Needs you, the largest load the
            // app put on the database.
            const priced: Array<{ id: string; bids_count_rows: Array<{ id: string }> | null }> = []
            for (const chunk of pendingPricedChunks(pendingIds)) {
              const res = await auditDb.from('bids').select(PENDING_PRICED_SELECT).in('id', chunk).limit(1, { referencedTable: PENDING_PRICED_TABLE })
              if (res.error) throw new Error(res.error.message)
              priced.push(...((res.data ?? []) as unknown as Array<{ id: string; bids_count_rows: Array<{ id: string }> | null }>))
            }
            unpricedBidIds = unpricedPendingBidIds(pendingIds, priced)
          } catch {
            // Best-effort too — an unpriced audit then counts as pending, as before.
          }
        }
        // The robots' open questions (fail-soft: RLS-closed or a missing table reads as none).
        let questions = 0
        let plansAsks: RobotBlocked = NO_BLOCKED
        try {
          const { data: qs } = await auditDb.from('twin_questions').select('*').eq('status', 'open').limit(500)
          const open = (qs ?? []) as Array<OpenQuestionShape & { about_bid_id?: string | null; created_at?: string }>
          questions = openEstimatorQuestions(open)
          // Robot rounds PR 4 (v2.5734): the robot blocked on a bid's plans — the oldest open plans ask is the door.
          const plans = open.filter((q) => effectiveTwinQuestionKind(q) === 'plans' && q.about_bid_id).sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))
          const bidIds = [...new Set(plans.map((q) => q.about_bid_id as string))]
          if (bidIds.length > 0) {
            const { data: bids } = await auditDb.from('bids').select('id, bid_number, project_name').in('id', bidIds.slice(0, 50))
            const byId = new Map(((bids ?? []) as Array<{ id: string; bid_number: string | number | null; project_name: string | null }>).map((b) => [b.id, b]))
            const firstId = bidIds[0]!
            const fb = byId.get(firstId)
            plansAsks = { count: bidIds.length, first: { bidId: firstId, bidNumber: fb?.bid_number != null ? String(fb.bid_number) : null, project: fb?.project_name ?? null } }
          }
        } catch {
          // no questions surface — the audits count still does
        }
        if (cancelled) return
        setState({ pending: countWorkablePendingAudits(rows, sealedBidIds, unpricedBidIds), anyAudits: rows.length > 0, questions, plansAsks })
      } catch {
        // Missing table or transient error: keep the tab hidden rather than toasting.
        if (!cancelled) setState({ pending: 0, anyAudits: false, questions: 0, plansAsks: NO_BLOCKED })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [enabled])

  return state
}
