/**
 * A delivery's arrival (punch list #502, PR 3b): the one place the arrival sheet reads and writes the database.
 * Three calls to the functions of migration `20261210031118`. Nothing here decides anything: `deliveryArrival.ts`
 * and the database do. The press is safe to send again: the same press sent twice keeps one row.
 */
import { supabase } from '../supabase'
import { checkSupabaseError, withSupabaseRetry } from '../../utils/errorHandling'
import { jobLoadsFromRows, type ArriveArgs, type JobLoad } from './deliveryArrival'

export interface DeliveryArrivalIo {
  /** The job's loads due today or overdue and not in. None for a person who may not take a delivery on the job. */
  loads: (jobId: string) => Promise<JobLoad[]>
  /** The press. It answers the arrival's id, and throws with the database's reason when it is refused. */
  arrive: (args: ArriveArgs) => Promise<string>
  /** The ticket's photo, by the person who pressed, the day they pressed. */
  setTicket: (arrivalId: string, ticketId: string) => Promise<void>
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
}
