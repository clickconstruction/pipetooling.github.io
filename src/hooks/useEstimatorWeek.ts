/**
 * Bids → Estimators: the page's reads. The thirty days that end with the week on screen, so a person's bid work puts
 * them on the page (`estimatorWeek.ts` holds the rules), and the hours and the names of the bids those days hold.
 * Reads only.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { bidHoursCalls, readBidHours, type BidHoursRow } from '../lib/bids/bidHours'
import {
  bidWholeSeconds,
  canBeOnEstimatorsPage,
  estimatorDays,
  estimatorPeople,
  estimatorWindow,
  estimatorWorked,
  type EstimatorClockedRow,
  type EstimatorKeptRow,
  type EstimatorPageUser,
} from '../lib/bids/estimatorWeek'
import { fetchKeptBidDays } from '../lib/clock/bidDayLabelsIo'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'

export type EstimatorBidLabel = {
  id: string
  bid_number: string | null
  service_type_id: string | null
  project_name: string | null
  bid_value: number | null
  gc_builder_name: string | null
}

type NestedName = { name: string | null } | { name: string | null }[] | null
type BidLabelRowRaw = Omit<EstimatorBidLabel, 'gc_builder_name'> & { customers: NestedName; bids_gc_builders: NestedName }

const LABEL_IDS_A_READ = 100

const nestedName = (v: NestedName): string | null => (Array.isArray(v) ? v[0]?.name ?? null : v?.name ?? null)

async function loadBidLabels(bidIds: readonly string[]): Promise<Map<string, EstimatorBidLabel>> {
  const out = new Map<string, EstimatorBidLabel>()
  for (let i = 0; i < bidIds.length; i += LABEL_IDS_A_READ) {
    const part = bidIds.slice(i, i + LABEL_IDS_A_READ)
    const rows = await withSupabaseRetry(
      async () =>
        supabase
          .from('bids')
          .select('id, bid_number, service_type_id, project_name, bid_value, customers(name), bids_gc_builders(name)')
          .in('id', part),
      'estimators tab: load bid labels',
    )
    for (const { customers, bids_gc_builders, ...bid } of (rows ?? []) as BidLabelRowRaw[]) {
      out.set(bid.id, { ...bid, gc_builder_name: nestedName(customers) ?? nestedName(bids_gc_builders) })
    }
  }
  return out
}

/** The hours of the bids, and the reason when they could not be read: the page then says so and draws the time seen. */
async function loadHours(bidIds: readonly string[]): Promise<{ rows: BidHoursRow[]; failed: string | null }> {
  try {
    const answers = await Promise.all(
      bidHoursCalls(bidIds).map((p_bid_ids) =>
        withSupabaseRetry(async () => supabase.rpc('list_bid_hours', { p_bid_ids }), 'estimators tab: load bid hours'),
      ),
    )
    return { rows: answers.flatMap((a) => readBidHours(a)), failed: null }
  } catch (e: unknown) {
    return { rows: [], failed: formatErrorMessage(e, 'the hours could not be read') }
  }
}

type Loaded = {
  users: EstimatorPageUser[]
  alwaysIds: Set<string>
  kept: EstimatorKeptRow[]
  clocked: EstimatorClockedRow[]
  hours: BidHoursRow[]
  labels: Map<string, EstimatorBidLabel>
  hoursFailed: string | null
}

async function readWeek(fromYmd: string, toYmd: string): Promise<Loaded> {
  const [usersRaw, alwaysRaw] = await Promise.all([
    withSupabaseRetry(
      async () =>
        supabase
          .from('users')
          .select('id, name, role, archived_at, is_digital_twin, is_sample, is_walk_tester')
          .is('archived_at', null)
          .order('name', { ascending: true, nullsFirst: false }),
      'estimators tab: load users',
    ),
    withSupabaseRetry(async () => supabase.from('bid_estimators_extra_users').select('user_id'), 'estimators tab: load always shown'),
  ])
  const users: EstimatorPageUser[] = usersRaw ?? []
  const alwaysIds = new Set((alwaysRaw ?? []).map((r) => r.user_id))
  const ids = users.filter((u) => canBeOnEstimatorsPage(u, { includeDev: alwaysIds.has(u.id) })).map((u) => u.id)
  if (ids.length === 0) return { users, alwaysIds, kept: [], clocked: [], hours: [], labels: new Map(), hoursFailed: null }

  const [kept, clockedRaw] = await Promise.all([
    fetchKeptBidDays(ids, fromYmd, toYmd),
    withSupabaseRetry(
      async () => supabase.rpc('list_bid_estimators_window_hours', { p_user_ids: ids, p_start_date: fromYmd, p_end_date: toYmd }),
      'estimators tab: load time clocked onto bids',
    ),
  ])
  const clocked: EstimatorClockedRow[] = clockedRaw ?? []
  const bidIds = [...new Set([...kept, ...clocked].map((r) => r.bid_id))]
  const [hours, labels] = await Promise.all([loadHours(bidIds), loadBidLabels(bidIds)])
  return { users, alwaysIds, kept, clocked, hours: hours.rows, labels, hoursFailed: hours.failed }
}

const NOTHING: Loaded = { users: [], alwaysIds: new Set(), kept: [], clocked: [], hours: [], labels: new Map(), hoursFailed: null }

export function useEstimatorWeek({ active, weekStartYmd, todayYmd }: { active: boolean; weekStartYmd: string; todayYmd: string }) {
  const { fromYmd, toYmd } = estimatorWindow(weekStartYmd, todayYmd)
  const [loaded, setLoaded] = useState<{ key: string; data: Loaded } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reads, setReads] = useState(0)
  const latest = useRef(0)
  const key = `${fromYmd}|${toYmd}`

  useEffect(() => {
    if (!active) return
    const mine = ++latest.current
    setError(null)
    readWeek(fromYmd, toYmd).then(
      (data) => {
        // A week asked for and left again must not draw over the one on screen.
        if (latest.current === mine) setLoaded({ key, data })
      },
      (e: unknown) => {
        if (latest.current === mine) setError(formatErrorMessage(e, 'The Estimators page could not be read'))
      },
    )
    return () => {
      latest.current += 1
    }
  }, [active, fromYmd, toYmd, key, reads])

  const data = loaded?.key === key ? loaded.data : null
  const shaped = useMemo(() => {
    const d = data ?? NOTHING
    const days = estimatorDays({ kept: d.kept, clocked: d.clocked, hours: d.hours, fromYmd, toYmd })
    const worked = estimatorWorked(days)
    return {
      days,
      workedDays: worked.ymds,
      people: estimatorPeople({ users: d.users, workedIds: worked.userIds, alwaysIds: d.alwaysIds }),
      alwaysIds: d.alwaysIds,
      users: d.users,
      whole: bidWholeSeconds(d.hours),
      labels: d.labels,
      hoursFailed: d.hoursFailed,
    }
  }, [data, fromYmd, toYmd])
  const reload = useCallback(() => setReads((n) => n + 1), [])
  return { ...shaped, loading: data === null && error === null, error, reload, fromYmd, toYmd }
}
