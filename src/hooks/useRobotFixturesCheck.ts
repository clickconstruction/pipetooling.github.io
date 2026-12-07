import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { CHECK_ROW_COLUMNS, type CheckAnswer, type CheckPull, type CheckRow, type MissedRow } from '../lib/bids/robotFixturesCheck'
import { formatErrorMessage } from '../utils/errorHandling'

// The answer columns, bid_fixture_missed_rows, the read under the check and the four doors land with 20261207192118_robot_fixtures_check
// (v2.9491); the generated types follow the push, and the names are read at run time until then.
const db = supabase as unknown as SupabaseClient

export type RobotFixturesCheckState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'none' }
  | { kind: 'ready'; pull: CheckPull; rows: CheckRow[]; missed: MissedRow[] }
  | { kind: 'failed'; message: string }

/**
 * The fixtures check on a bid set *Beside me* (punch list #468, step 2): the robot's newest read, and, once she has
 * pressed *Check the robot's fixtures*, its rows as the check shows them and the rows she says it missed. Before
 * that press no row is read at all: the read is found through `robot_fixtures_check_pull`, which answers its id
 * and the check's stamps alone. A row's price and backing text are never read here
 * (`CHECK_ROW_COLUMNS`). The four doors are SECURITY DEFINER RPCs that hold who may check.
 */
export function useRobotFixturesCheck(bidId: string | null, enabled: boolean): {
  state: RobotFixturesCheckState
  reload: () => void
  open: (pullId: string) => Promise<{ rows: number; first: boolean }>
  answer: (rowId: string, answer: CheckAnswer, count: number | null, reason: string | null) => Promise<{ answered: number; rows: number; checked: boolean }>
  addMissed: (pullId: string, name: string, count: number) => Promise<string>
  removeMissed: (id: string) => Promise<void>
} {
  const [state, setState] = useState<RobotFixturesCheckState>({ kind: 'idle' })
  const [gen, setGen] = useState(0)
  const reload = useCallback(() => setGen((g) => g + 1), [])

  useEffect(() => {
    if (!enabled || !bidId) {
      setState({ kind: 'idle' })
      return
    }
    let cancelled = false
    void (async () => {
      // A reload keeps what is on the screen until the new read lands, so an answer does not blank the rows.
      setState((prev) => (prev.kind === 'ready' ? prev : { kind: 'loading' }))
      try {
        // The read's id and the check's stamps come from a function and not the table, so the press finds its read
        // whoever may read the read's own row (punch list #468, the read rule of step 2's call 14).
        const { data: pull, error } = await db.rpc('robot_fixtures_check_pull', { p_bid_id: bidId })
        if (cancelled) return
        if (error) throw error
        if (!pull) {
          setState({ kind: 'none' })
          return
        }
        const p = pull as CheckPull
        if (!p.check_opened_at) {
          setState({ kind: 'ready', pull: p, rows: [], missed: [] })
          return
        }
        const [rowsRes, missedRes] = await Promise.all([
          db.from('bid_fixture_pull_rows').select(CHECK_ROW_COLUMNS).eq('pull_id', p.id).order('sequence_order').limit(400),
          db.from('bid_fixture_missed_rows').select('id, name, count').eq('pull_id', p.id).order('created_at').limit(200),
        ])
        if (cancelled) return
        if (rowsRes.error) throw rowsRes.error
        if (missedRes.error) throw missedRes.error
        setState({ kind: 'ready', pull: p, rows: (rowsRes.data ?? []) as unknown as CheckRow[], missed: (missedRes.data ?? []) as MissedRow[] })
      } catch (e) {
        if (!cancelled) setState({ kind: 'failed', message: formatErrorMessage(e) })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [bidId, enabled, gen])

  const call = useCallback(async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.rpc(fn, args)
    if (error) throw new Error(formatErrorMessage(error))
    return data as T
  }, [])

  return {
    state,
    reload,
    open: (pullId) => call('open_robot_fixtures_check', { p_pull_id: pullId }),
    answer: (rowId, answer, count, reason) => call('answer_robot_fixture', { p_row_id: rowId, p_answer: answer, p_count: count, p_reason: reason }),
    addMissed: (pullId, name, count) => call('add_robot_fixture_missed', { p_pull_id: pullId, p_name: name, p_count: count }),
    removeMissed: async (id) => {
      await call<null>('remove_robot_fixture_missed', { p_id: id })
    },
  }
}
