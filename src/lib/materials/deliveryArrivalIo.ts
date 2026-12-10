/**
 * A delivery's arrival (punch list #502, PR 3b): the one place the arrival sheet reads and writes the database.
 * Three calls to the functions of migration `20261210031118`, and the landing of migration `20261210223800`. Nothing
 * here decides anything: `deliveryArrival.ts`, `deliveryLanding.ts` and the database do. The press is safe to send
 * again: the same press sent twice keeps one row, and the same landing sent twice lands once.
 */
import { supabase } from '../supabase'
import { checkSupabaseError, withSupabaseRetry } from '../../utils/errorHandling'
import { jobLoadsFromRows, type ArriveArgs, type JobLoad } from './deliveryArrival'
import { landingOf, type Landing } from './deliveryLanding'

export interface DeliveryArrivalIo {
  /** The job's loads due today or overdue and not in. None for a person who may not take a delivery on the job. */
  loads: (jobId: string) => Promise<JobLoad[]>
  /** The press. It answers the arrival's id, and throws with the database's reason when it is refused. */
  arrive: (args: ArriveArgs) => Promise<string>
  /** The ticket's photo, by the person who pressed, the day they pressed. */
  setTicket: (arrivalId: string, ticketId: string) => Promise<void>
  /**
   * An order's parts into the job's Unsorted place, by the person who pressed (call 502-U1). The database lands them
   * only where the load's typed number names exactly one Materials purchase order, and says why when it lands none.
   */
  land: (arrivalId: string) => Promise<Landing | null>
}

export async function fetchJobLoads(jobId: string): Promise<JobLoad[]> {
  const result = await supabase.rpc('delivery_loads_for_job', { p_job_id: jobId })
  checkSupabaseError(result, 'read the deliveries arriving on this job')
  return jobLoadsFromRows(result.data)
}

export const supabaseDeliveryArrivalIo: DeliveryArrivalIo = {
  loads: fetchJobLoads,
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
  land: async (arrivalId) => landingOf(await withSupabaseRetry(() => supabase.rpc('delivery_land_order', { p_arrival_id: arrivalId }), 'land the order in Unsorted')),
}
