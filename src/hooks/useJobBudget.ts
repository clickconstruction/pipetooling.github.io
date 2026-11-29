import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import { formatErrorMessage } from '../utils/errorHandling'
import { bidRateNeeded, type AwardBaselineRpcArgs } from '../lib/jobs/awardBaseline'
import { saveBidLaborRate } from '../lib/jobs/bidLaborRateIo'
import { JOB_BUDGET_CHANGED_EVENT } from '../lib/jobs/awardBaselineIo'

/** The event a landed baseline raises. Its name lives in `src/lib/jobs/awardBaselineIo.ts`, beside the write that raises it (punch list #434). */
export { JOB_BUDGET_CHANGED_EVENT }

/**
 * One job's budget (Burn against the bid, PR 2 — v2.3299): the `job_budgets`
 * row, the ranked bid candidates while there is none, and the linked bid's
 * live breakdown when the job is linked but nothing was snapshotted yet. The
 * four writes go through the PR 1 RPCs (the server decides who may link —
 * SECURITY INVOKER over the caller's jobs_ledger access). Reloads after
 * every write so the card and Burn read the same row.
 */

export type JobBudgetRow = Database['public']['Tables']['job_budgets']['Row']

export type SuggestedBid = {
  bid_id: string
  bid_number: string | null
  project_name: string | null
  bid_value: number | null
  agreed_value: number | null
  outcome: string | null
  customer_name: string | null
  rank: number
  reason: string
  has_estimate: boolean
  estimate_hours: number
  linked_jobs: number
}

/** `bid_estimate_breakdown` as jsonb. */
export type BidEstimateBreakdown = {
  bid_id: string
  bid_number: string | null
  project_name: string | null
  bid_value: number | null
  agreed_value: number | null
  bid_version_id?: string | null
  has_estimate: boolean
  labor_hours: number
  labor_rate: number | null
  labor_usd: number
  materials_usd: number
  subs_usd: number
  other_usd: number
  total_direct_usd: number
  completeness: { rows_total: number; rows_with_hours: number; rate_set: boolean; materials_source: string; usable: boolean }
}

export type JobBudgetState = {
  loading: boolean
  busy: boolean
  error: string | null
  row: JobBudgetRow | null
  candidates: SuggestedBid[]
  /** The linked bid's live breakdown when the job carries a bid_id but no snapshot (or to compare against the snapshot). */
  linkedBreakdown: BidEstimateBreakdown | null
  reload: () => Promise<void>
  /** Take the bid's estimate; `fallbackRateUsd` is saved on a bid with hours and no rate of its own first. */
  linkAndSnapshot: (bidId: string, fallbackRateUsd?: number | null) => Promise<boolean>
  /** The book's assumed hours as the budget, kind book (punch list #234 PR 1a). */
  setBook: (args: { laborHours: number; laborRate: number | null; book: Record<string, unknown> }) => Promise<boolean>
  /** The award press: the live row by its source, then the award stamped once (`award_job_baseline`). */
  award: (args: AwardBaselineRpcArgs) => Promise<boolean>
  /** The planned finish on a project that has a baseline (PR 2); `replace` rewrites one already frozen. */
  setPlanned: (args: { source: 'rough' | 'assumed' | 'typed'; start: string | null; finish: string; detail?: Record<string, unknown>; replace?: boolean }) => Promise<boolean>
  setTyped: (args: { laborHours: number; laborRate: number | null; materialsUsd: number; subsUsd: number; otherUsd?: number; note?: string | null }) => Promise<boolean>
  clear: () => Promise<boolean>
}

export function useJobBudget(jobId: string | null, linkedBidId: string | null, enabled: boolean): JobBudgetState {
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [row, setRow] = useState<JobBudgetRow | null>(null)
  const [candidates, setCandidates] = useState<SuggestedBid[]>([])
  const [linkedBreakdown, setLinkedBreakdown] = useState<BidEstimateBreakdown | null>(null)

  const reload = useCallback(async () => {
    if (!enabled || !jobId) {
      setRow(null)
      setCandidates([])
      setLinkedBreakdown(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const { data: budget, error: bErr } = await supabase.from('job_budgets').select('*').eq('job_id', jobId).maybeSingle()
      if (bErr) throw bErr
      const r = (budget as JobBudgetRow | null) ?? null
      setRow(r)
      const bidToRead = r?.bid_id ?? linkedBidId
      if (bidToRead) {
        const { data: bd, error: bdErr } = await supabase.rpc('bid_estimate_breakdown', { p_bid_id: bidToRead })
        if (bdErr) throw bdErr
        setLinkedBreakdown((bd as unknown as BidEstimateBreakdown | null) ?? null)
      } else setLinkedBreakdown(null)
      if (!r && !linkedBidId) {
        const { data: sug, error: sErr } = await supabase.rpc('suggest_bids_for_job', { p_job_id: jobId })
        if (sErr) throw sErr
        setCandidates(((sug ?? []) as unknown as SuggestedBid[]).map((c) => ({ ...c, bid_value: c.bid_value != null ? Number(c.bid_value) : null, agreed_value: c.agreed_value != null ? Number(c.agreed_value) : null, estimate_hours: Number(c.estimate_hours) || 0 })))
      } else setCandidates([])
    } catch (e) {
      setError(formatErrorMessage(e, 'Could not load the job budget'))
    } finally {
      setLoading(false)
    }
  }, [enabled, jobId, linkedBidId])

  useEffect(() => {
    void reload()
  }, [reload])

  const run = useCallback(
    async (fn: () => PromiseLike<{ error: { message: string } | null }>, fallback: string): Promise<boolean> => {
      if (!jobId) return false
      setBusy(true)
      setError(null)
      try {
        const { error: err } = await fn()
        if (err) throw err
        await reload()
        return true
      } catch (e) {
        setError(formatErrorMessage(e, fallback))
        return false
      } finally {
        setBusy(false)
      }
    },
    [jobId, reload],
  )

  // `fallbackRateUsd`: the company rate, saved on a bid whose rows carry hours but whose estimate has no rate of its own
  // before the snapshot, so the baseline reads the Labor tab's dollars (slip 8 of punch list #234's second walk).
  const linkAndSnapshot = useCallback(
    (bidId: string, fallbackRateUsd: number | null = null) =>
      run(async () => {
        if (fallbackRateUsd != null && fallbackRateUsd > 0 && linkedBreakdown?.bid_id === bidId && bidRateNeeded(linkedBreakdown)) await saveBidLaborRate(bidId, fallbackRateUsd)
        return supabase.rpc('snapshot_job_budget_from_bid', { p_job_id: jobId!, p_bid_id: bidId })
      }, 'Could not link the bid'),
    [run, jobId, linkedBreakdown],
  )
  const setTyped = useCallback(
    (args: { laborHours: number; laborRate: number | null; materialsUsd: number; subsUsd: number; otherUsd?: number; note?: string | null }) =>
      run(
        () =>
          supabase.rpc('set_typed_job_budget', {
            p_job_id: jobId!,
            p_labor_hours: args.laborHours,
            p_labor_rate: args.laborRate ?? 0,
            p_materials_usd: args.materialsUsd,
            p_subs_usd: args.subsUsd,
            p_other_usd: args.otherUsd ?? 0,
            p_note: args.note ?? undefined,
          }),
        'Could not save the budget',
      ),
    [run, jobId],
  )
  const clear = useCallback(() => run(() => supabase.rpc('clear_job_budget', { p_job_id: jobId! }), 'Could not clear the budget'), [run, jobId])
  // The two PR 1a functions are called through a cast until the types carry them.
  const setBook = useCallback(
    (args: { laborHours: number; laborRate: number | null; book: Record<string, unknown> }) =>
      run(async () => {
        const res = await supabase.rpc('set_book_job_budget' as never, { p_job_id: jobId!, p_labor_hours: args.laborHours, p_labor_rate: args.laborRate ?? 0, p_book: args.book } as never)
        if (!res.error) window.dispatchEvent(new Event(JOB_BUDGET_CHANGED_EVENT))
        return res
      }, "Could not write the book's hours as the budget"),
    [run, jobId],
  )
  const award = useCallback(
    (args: AwardBaselineRpcArgs) =>
      run(async () => {
        // A bid pick carrying the company rate saves it on the bid first (the kernel's cue; slip 8 of the second walk).
        if (args.p_source === 'bid' && args.p_bid_id && args.p_labor_rate != null && args.p_labor_rate > 0) await saveBidLaborRate(args.p_bid_id, args.p_labor_rate)
        const res = await supabase.rpc('award_job_baseline' as never, { ...args, p_job_id: jobId! } as never)
        if (!res.error) window.dispatchEvent(new Event(JOB_BUDGET_CHANGED_EVENT))
        return res
      }, 'Could not write the baseline'),
    [run, jobId],
  )

  const setPlanned = useCallback(
    (args: { source: 'rough' | 'assumed' | 'typed'; start: string | null; finish: string; detail?: Record<string, unknown>; replace?: boolean }) =>
      run(async () => {
        const res = await supabase.rpc('set_job_planned_finish' as never, { p_job_id: jobId!, p_source: args.source, p_start: args.start, p_finish: args.finish, p_detail: args.detail ?? {}, p_replace: args.replace ?? false } as never)
        if (!res.error) window.dispatchEvent(new Event(JOB_BUDGET_CHANGED_EVENT))
        return res
      }, 'Could not write the planned finish'),
    [run, jobId],
  )

  return { loading, busy, error, row, candidates, linkedBreakdown, reload, linkAndSnapshot, setTyped, clear, setBook, award, setPlanned }
}
