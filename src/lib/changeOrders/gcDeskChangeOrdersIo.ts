import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import type { GcDeskChangeOrderRow, GcDeskProject } from './gcDeskChangeOrders'

/** The office view's columns: a change order's non-money half. */
export const GC_DESK_OFFICE_COLUMNS = 'id, project_id, number, description, status, sent_on, answered_on, days'
/** The money team's columns: the same, with the customer's price. */
export const GC_DESK_MONEY_COLUMNS = `${GC_DESK_OFFICE_COLUMNS}, price`

/** How many ids one `.in()` carries, so a large site's read stays inside a URL. */
const ID_SLICE = 100

export type GcDeskChangeOrdersRead = {
  projects: GcDeskProject[]
  rows: GcDeskChangeOrderRow[]
  /** Why the rows did not come, or null. */
  error: string | null
}

const NONE: GcDeskChangeOrdersRead = { projects: [], rows: [], error: null }

function slices<T>(ids: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size))
  return out
}

/**
 * The GC desk's change orders on a set of jobs (punch list #491, PR 6). Two reads at most. First the GC projects
 * that bill these jobs, which the GC office reads and nobody else: for anyone else, and on jobs that are no GC
 * project's, it comes back empty and the second read never leaves. Then the change orders on those projects, from
 * the table for the GC money team (`money`), and from the view with no money in it for the rest of the office.
 * It fails soft: the list stands without the group and says why.
 */
export async function readGcDeskChangeOrders(jobIds: readonly string[], money: boolean): Promise<GcDeskChangeOrdersRead> {
  const ids = [...new Set(jobIds.filter(Boolean))]
  if (ids.length === 0) return NONE
  try {
    const projects = (
      await Promise.all(
        slices(ids, ID_SLICE).map((slice) =>
          // A GC project's key is `project_id`: the table has no `id` of its own.
          withSupabaseRetry(() => supabase.from('gc_projects').select('project_id, billing_job_id').in('billing_job_id', slice), 'read project list').then((data) =>
            (data ?? []).map((p): GcDeskProject => ({ id: p.project_id, billing_job_id: p.billing_job_id })),
          ),
        ),
      )
    ).flat()
    if (projects.length === 0) return NONE
    // The view's row is nullable in every column, and the table's is not: one untyped read for both.
    const db = supabase as unknown as SupabaseClient
    const rows = (
      await Promise.all(
        slices(
          projects.map((p) => p.id),
          ID_SLICE,
        ).map((slice) =>
          withSupabaseRetry(
            () =>
              db
                .from(money ? 'gc_change_orders' : 'gc_change_orders_office')
                .select(money ? GC_DESK_MONEY_COLUMNS : GC_DESK_OFFICE_COLUMNS)
                .in('project_id', slice)
                .order('number'),
            'read owner change order list',
          ).then((data) => (data ?? []) as unknown as GcDeskChangeOrderRow[]),
        ),
      )
    ).flat()
    return { projects, rows, error: null }
  } catch (e) {
    return { projects: [], rows: [], error: formatErrorMessage(e, 'The GC desk’s change orders could not be read.') }
  }
}
