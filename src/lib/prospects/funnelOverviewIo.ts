/**
 * Prospects → Overview's reads (punch list #450). Four parts, one for each door the viewer may hold, each read by
 * itself so a slow part never holds the others back. Every read runs as the signed-in person under the tables' own
 * row policies, and nothing here writes. The folds are `funnelOverview.ts`'s.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { fetchAllRows } from '../supabasePaging'
import { databaseErrorFromResult, type SupabaseClientResult } from '../../utils/errorHandling'
import { DEFAULT_VALUE_FLOOR, RESEARCH_CITIES, contactKeys } from '../research/permitResearch'
import { loadContactHistory, loadWaitingPermits } from '../research/permitResearchIo'
import { skimBuilderContext } from '../research/permitBuilders'
import { scoresMiles } from '../research/permitCityDoors'
import { skimDeck } from '../research/permitSkim'
import { bandCounts, permitBand, type BandCounts } from '../research/permitBand'
import { resolveOfficeAnchor } from '../officeAddressSettings'
import { weekRange } from './prospectWeekReport'
import {
  foldDeckCounts,
  foldHiringCounts,
  sumPermitCounts,
  type CallLite,
  type CandidateLite,
  type DeckCounts,
  type HiringCounts,
  type PermitCounts,
  type ProspectLite,
  type RollCounts,
  type SubsCounts,
  type ThreadLite,
  type WeekCounts,
} from './funnelOverview'

// Some of these tables and both permit reads are newer than the generated types: one untyped client for the page.
const db = supabase as unknown as SupabaseClient

/** The permit count takes a first day. The page counts everything on file, so the day is before any permit. */
const PERMITS_SINCE = '2000-01-01'

type Paged<T> = PromiseLike<SupabaseClientResult<T[]>>

/** A head count as far as this file narrows one: `is` and `eq`, then awaited. */
type CountQuery = PromiseLike<{ count: number | null; error: { message: string } | null; status?: number }> & {
  is(column: string, value: null): CountQuery
  eq(column: string, value: string): CountQuery
}

async function headCount(table: string, narrow: (q: CountQuery) => CountQuery, label: string): Promise<number> {
  const res = await narrow(db.from(table).select('id', { count: 'exact', head: true }) as unknown as CountQuery)
  if (res.error) throw databaseErrorFromResult(res.error, label, res.status)
  return res.count ?? 0
}

/**
 * Jobs, steps one and two: the permit count and the skim's wait, a city at a time since each is a heavy read. A
 * city that cannot be read is left out and the rest are counted, as the Dashboard's skim line does.
 */
export async function loadPermitCounts(): Promise<PermitCounts> {
  const cities: Parameters<typeof sumPermitCounts>[0][number][] = []
  for (const city of RESEARCH_CITIES) {
    try {
      const [funnel, wait] = await Promise.all([
        db.rpc('permit_funnel', { p_city: city, p_since: PERMITS_SINCE }),
        db.rpc('permit_skim_wait', { p_city: city, p_floor: DEFAULT_VALUE_FLOOR }),
      ])
      if (funnel.error && wait.error) continue
      const f = (funnel.data ?? {}) as { arrived?: number; skimmed?: number; kept?: number; pursuing?: number }
      const w = (Array.isArray(wait.data) ? wait.data[0] : wait.data) as { waiting?: number; oldest_on?: string | null } | null | undefined
      cities.push({
        arrived: f.arrived ?? 0,
        skimmed: f.skimmed ?? 0,
        kept: f.kept ?? 0,
        pursuing: f.pursuing ?? 0,
        waiting: w?.waiting ?? 0,
        oldestOn: w?.oldest_on ?? null,
      })
    } catch {
      // One city that cannot be read does not hide the others.
    }
  }
  return sumPermitCounts(cities)
}

/**
 * Jobs, step one, by band (punch list #464, step 1): the permits that wait on the skim, read a city at a time and
 * each read against what we want as the skim's own deck reads it, so the three counts are the ones the skim's
 * three presses say. Only the rows that wait travel. Null when no city could be read, or when one could not:
 * a sum that leaves a city out would not add up to the count that waits.
 */
export async function loadPermitBandCounts(todayYmd: string): Promise<BandCounts | null> {
  const office = await resolveOfficeAnchor().catch(() => null)
  const total: BandCounts = { want: 0, acceptable: 0, not_fit: 0 }
  for (const city of RESEARCH_CITIES) {
    const rows = await loadWaitingPermits(city, DEFAULT_VALUE_FLOOR)
    if (!rows) return null
    if (rows.length === 0) continue
    // Our history with the names in the deck, as the deck reads it. Without it the deck still stands.
    const keys = [...new Set(rows.flatMap((r) => contactKeys(r.contact)))].sort()
    const history = keys.length > 0 ? await loadContactHistory(keys).catch(() => new Map()) : new Map()
    const ctx = { todayYmd, office, history, scoreMiles: scoresMiles(city, office), ...skimBuilderContext(rows) }
    const counts = bandCounts(skimDeck(rows, ctx, DEFAULT_VALUE_FLOOR).map((card) => permitBand(card, ctx)))
    total.want += counts.want
    total.acceptable += counts.acceptable
    total.not_fit += counts.not_fit
  }
  return total
}

/** Jobs' deck and the whole Subs funnel: every lane's rows and calls, folded once. The bench's count is fail-soft. */
export async function loadDeckCounts(opts: { hideZz: boolean; nowMs: number }): Promise<{ deck: DeckCounts; subs: SubsCounts; week: WeekCounts }> {
  const [prospects, calls, ranks, bench, threads] = await Promise.all([
    fetchAllRows<ProspectLite>(
      (from, to) => db.from('prospects').select('id, kind, prospect_fit_status, company_name, priority').order('id').range(from, to) as unknown as Paged<ProspectLite>,
      'read the prospects',
    ),
    fetchAllRows<CallLite>(
      (from, to) =>
        db
          .from('prospect_comments')
          .select('prospect_id, interaction_type, created_at')
          .in('interaction_type', ['answered', 'didnt_answer', 'converted'])
          .order('id')
          .range(from, to) as unknown as Paged<CallLite>,
      'read the calls',
    ),
    // The Board's pins and the bench are extras: a role they refuse still gets its counts.
    fetchAllRows<{ prospect_id: string }>(
      (from, to) => db.from('prospect_trade_ranks').select('prospect_id').order('prospect_id').range(from, to) as unknown as Paged<{ prospect_id: string }>,
      'read the Board',
    ).catch(() => [] as Array<{ prospect_id: string }>),
    headCount('gc_companies', (q) => q, 'read the bench').catch(() => null),
    // Their Messages threads (the card's Open their thread): fail-soft, since the deck's roles are wider than Messages'.
    fetchAllRows<ThreadLite>(
      (from, to) => db.from('contacts').select('prospect_id, state').not('prospect_id', 'is', null).order('id').range(from, to) as unknown as Paged<ThreadLite>,
      'read their threads',
    ).catch(() => null),
  ])
  return foldDeckCounts(prospects, calls, new Set(ranks.map((r) => r.prospect_id)), bench, {
    hideZz: opts.hideZz,
    weekStartMs: weekRange(opts.nowMs, 0).startMs,
    threads,
  })
}

/** Hires, step one: the State roll's licensed plumbers still on the roll, and the journeymen among them. */
export async function loadRollCounts(): Promise<RollCounts> {
  const [licensed, journeymen] = await Promise.all([
    headCount('license_roll', (q) => q.is('gone_on', null), 'read the State roll'),
    headCount('license_roll', (q) => q.is('gone_on', null).eq('license_class', 'journeyman'), 'read the State roll'),
  ])
  return { licensed, journeymen }
}

/** Hires, steps two to the end: the Hiring board's cards as the viewer may read them, and the roles' names. */
export async function loadHiringCounts(): Promise<HiringCounts> {
  const [candidates, roles] = await Promise.all([
    fetchAllRows<CandidateLite>(
      (from, to) => db.from('team_prospects').select('status, role_id, created_at').order('id').range(from, to) as unknown as Paged<CandidateLite>,
      'read the Hiring board',
    ),
    fetchAllRows<{ id: string; name: string }>(
      (from, to) => db.from('team_prospect_roles').select('id, name').order('id').range(from, to) as unknown as Paged<{ id: string; name: string }>,
      'read the Hiring board',
    ),
  ])
  return foldHiringCounts(candidates, roles)
}
