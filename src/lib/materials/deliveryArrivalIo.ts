/**
 * A delivery's arrival (punch list #502, PR 3b): the one place the arrival sheet reads and writes the database.
 * Three calls to the functions of migration `20261210031118`, and the landing of migration `20261210223800`. Nothing
 * here decides anything: `deliveryArrival.ts`, `deliveryLanding.ts` and the database do. The press is safe to send
 * again: the same press sent twice keeps one row, and the same landing sent twice lands once.
 */
import { fetchAllRows } from '../supabasePaging'
import { supabase } from '../supabase'
import { checkSupabaseError, withSupabaseRetry } from '../../utils/errorHandling'
import { jobLoadsFromRows, type ArriveArgs, type JobLoad } from './deliveryArrival'
import { landingOf, type Landing } from './deliveryLanding'

export type PendingInventory = { id: string; jobId: string; order: string; on: string; at: string; jobName: string | null }

export interface DeliveryArrivalIo {
  /** After an uncertain result, check for the committed receipt before proposing a second call. */
  receipt?: (arrivalId: string) => Promise<Landing | null>
  /** Only the recipient can retry. Finished orders are absent from the normal due-load feed. */
  pending?: (userId: string, jobId?: string) => Promise<PendingInventory[]>
  /** The job's loads due today or overdue and not in. None for a person who may not take a delivery on the job. */
  loads: (jobId: string) => Promise<JobLoad[]>
  /** The press. It answers the arrival's id, and throws with the database's reason when it is refused. */
  arrive: (args: ArriveArgs) => Promise<string>
  /** The ticket's photo, by the person who pressed, the day they pressed. */
  setTicket: (arrivalId: string, ticketId: string) => Promise<void>
  /**
   * An order's parts into the job's Unsorted place, by the person who pressed (call 502-U1). The database lands them
   * from one explicit pick, or without a pick from one exact name, and says why when nothing lands.
   */
  land: (arrivalId: string) => Promise<Landing | null>
}

export async function fetchJobLoads(jobId: string): Promise<JobLoad[]> {
  const result = await supabase.rpc('delivery_loads_for_job', { p_job_id: jobId })
  checkSupabaseError(result, 'read the deliveries arriving on this job')
  return jobLoadsFromRows(result.data)
}

// Pages may finish before the database push. A replaced RPC does not stop that deploy.
// Keep the old arrival path available, but never infer an open inventory update on the old schema.
const beforeRecovery = (error: { code?: string; message?: string } | null) =>
  (error?.code === '42703' || error?.code === 'PGRST204') && !!error.message?.includes('pending_inventory')

// A receipt and the inventory RPC can name an order the recipient cannot read.
// Only use the pending marker to establish retry eligibility. Neither name proves access.
export const supabaseDeliveryArrivalIo: DeliveryArrivalIo = {
  loads: fetchJobLoads,
  receipt: async (arrivalId) => {
    const read = await supabase.from('delivery_arrivals')
      .select('landed_at, landed_lines, pending_inventory')
      .eq('id', arrivalId).maybeSingle()
    if (beforeRecovery(read.error)) return { landed: 0, order: null, why: 'unconfirmed' }
    checkSupabaseError(read, 'check the saved delivery')
    const row: unknown = read.data
    if (row && typeof row === 'object' && 'landed_at' in row && row.landed_at && 'landed_lines' in row) {
      return landingOf({ landed: row.landed_lines })
    }
    if (row && typeof row === 'object' && 'pending_inventory' in row && row.pending_inventory) return null
    return { landed: 0, order: null, why: 'unconfirmed' }
  },
  pending: async (userId, jobId) => {
    // Separate from today's loads. A failed post can survive midnight, a later shift, or a device change.
    // Validate this migration's new marker at the boundary before offering any write.
    const rows = await fetchAllRows<unknown>(async (from, to) => {
      let query = supabase.from('delivery_arrivals')
        .select('id, job_id, by_user, arrived_on, arrived_at, pending_inventory, landed_at, source, answer, job:jobs_ledger!delivery_arrivals_job_id_fkey(job_name)')
        .eq('by_user', userId).eq('source', 'order').eq('answer', 'all')
        .is('landed_at', null).not('pending_inventory', 'is', null)
      if (jobId) query = query.eq('job_id', jobId)
      const page = await query.order('arrived_at').order('id').range(from, to)
      if (beforeRecovery(page.error)) return { data: [], error: null }
      return page
    }, 'read unfinished inventory updates')
    return rows.flatMap((value) => {
      if (!value || typeof value !== 'object') return []
      const row = value as Record<string, unknown>
      if (row.by_user !== userId || (jobId && row.job_id !== jobId) || row.source !== 'order' || row.answer !== 'all' || row.landed_at !== null) return []
      const { id, job_id, pending_inventory, arrived_on, arrived_at, job } = row
      if (typeof id !== 'string' || !id || typeof job_id !== 'string' || !job_id || typeof pending_inventory !== 'string' || !pending_inventory.trim() || typeof arrived_on !== 'string' || typeof arrived_at !== 'string') return []
      const jobName = job && typeof job === 'object' && 'job_name' in job && typeof job.job_name === 'string' ? job.job_name : null
      return [{ id, jobId: job_id, order: 'Delivery', on: arrived_on, at: arrived_at, jobName }]
    })
  },
  arrive: async (args) => {
    // A wait names no lines and an order no wait, and a press with no place sends none: the function's own defaults.
    const { p_wait_id, p_missing, p_lat, p_lng, p_accuracy_m, ...rest } = args
    const sent = {
      ...rest,
      // The generated type names the wait as text, and the function takes none for an order.
      p_wait_id: p_wait_id as string,
      ...(p_missing !== null ? { p_missing } : {}),
      ...(p_lat !== null && p_lng !== null ? { p_lat, p_lng, ...(p_accuracy_m !== null ? { p_accuracy_m } : {}) } : {}),
    }
    const id = await withSupabaseRetry(() => supabase.rpc('delivery_arrive', sent), 'keep the arrival')
    if (!id) throw new Error('The arrival was not kept. Press again.')
    return id
  },
  setTicket: async (arrivalId, ticketId) => {
    await withSupabaseRetry(() => supabase.rpc('delivery_arrival_set_ticket', { p_arrival_id: arrivalId, p_ticket_id: ticketId }), 'put the ticket with the delivery')
  },
  land: async (arrivalId) => {
    const result = landingOf(await withSupabaseRetry(() => supabase.rpc('delivery_land_order', { p_arrival_id: arrivalId }), 'land the order in Unsorted'))
    return result && { ...result, order: null }
  },
}
