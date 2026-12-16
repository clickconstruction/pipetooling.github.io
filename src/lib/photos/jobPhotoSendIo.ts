/**
 * The database's half of the office's send of a job's photos to its customer (punch list #501, steps 6a and 6b,
 * `jobPhotoSend.ts`). Not pure. The interface stands alone so the press is drawn and tested with a stand-in.
 *
 * Every read here runs inside the press, never as the window draws: opening a customer's messages makes their thread
 * when there is none (`contact_for_customer`), as the job window's Text and Email pills do.
 */
import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'
import type { Contact } from '../contacts/kernel'
import type { BoxSettings } from '../messages/boxes'
import { loadCustomerContact } from '../messages/messagesIo'
import { loadBoxSettings } from '../messages/replyIo'
import type { SendKeptRow } from './jobPhotoSend'

export interface JobPhotoSendIo {
  /** The job's customer, or null when the job has none. Throws when the job cannot be read. */
  customer: (jobId: string) => Promise<string | null>
  /** The customer's own thread in Messages, made when there is none. */
  contact: (customerId: string) => Promise<Contact>
  /** Where each of these photos' pictures is kept, and its size. A photo the caller cannot read is left out. */
  kept: (ids: ReadonlyArray<string>) => Promise<SendKeptRow[]>
  /** The two boxes as Settings keeps them, for the number and the address a send goes from. */
  boxes: () => Promise<BoxSettings | null>
}

export const supabaseJobPhotoSendIo: JobPhotoSendIo = {
  customer: async (jobId) => {
    const res = await supabase.from('jobs_ledger').select('customer_id').eq('id', jobId).maybeSingle()
    checkSupabaseError(res, 'read the job')
    return res.data?.customer_id ?? null
  },
  contact: loadCustomerContact,
  kept: async (ids) => {
    if (ids.length === 0) return []
    const res = await supabase.from('job_photo_notes').select('id, storage_path, drive_file_id, bytes').in('id', [...ids])
    checkSupabaseError(res, 'read where the photos are kept')
    return res.data ?? []
  },
  boxes: () => loadBoxSettings(),
}
