/**
 * A site's ledger value multiplier (v2.9127): the read and the two writes of `on_site_multipliers`
 * (migration 20261202120756). The table's own rules decide who: the office roles read it, a dev or
 * a controller sets it, and an answer is undone by deleting its row.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { fetchAllRows } from '../supabasePaging'
import type { TieScope } from './partTiesIo'
import type { SiteMultiplier } from './siteLedgerValue'

// The table is younger than the generated types; the next types PR removes this cast.
const db = supabase as unknown as SupabaseClient

type Row = { id: string; multiplier: number | string; why: string; by_name: string; at: string }
const COLS = 'id, multiplier, why, by_name, at'
const multiplierOf = (r: Row): SiteMultiplier => ({ id: r.id, multiplier: Number(r.multiplier), why: r.why, byName: r.by_name, at: r.at })

/** Every answer of one site, oldest first. A site's answers are a handful of rows. */
export async function fetchSiteMultipliers(scope: TieScope): Promise<SiteMultiplier[]> {
  const data = await fetchAllRows<Row>((from, to) => {
    const q = db.from('on_site_multipliers').select(COLS)
    return ('developmentId' in scope ? q.eq('development_id', scope.developmentId) : q.eq('job_id', scope.jobId)).order('at').order('id').range(from, to)
  }, 'read the multiplier set for this site')
  return data.map(multiplierOf)
}

export async function insertSiteMultiplier(scope: TieScope, input: { multiplier: number; why: string }, byName: string): Promise<SiteMultiplier> {
  const { data, error } = await db
    .from('on_site_multipliers')
    .insert({
      ...('developmentId' in scope ? { development_id: scope.developmentId } : { job_id: scope.jobId }),
      multiplier: input.multiplier,
      why: input.why.trim().slice(0, 300),
      by_name: byName.slice(0, 120),
    })
    .select(COLS)
    .single()
  if (error) throw error
  return multiplierOf(data as Row)
}

export async function deleteSiteMultiplier(id: string): Promise<void> {
  const { error } = await db.from('on_site_multipliers').delete().eq('id', id)
  if (error) throw error
}
