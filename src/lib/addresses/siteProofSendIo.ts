/**
 * **Send to the client**, the reads and the send (punch list #439). The people on file at the client are read from
 * the customer's own record, under that table's row security. The packet goes through `send-site-proof-email`, which
 * reads the address again on the server and never takes one from here. Browser io, not pure; the rules are
 * `siteProofSend.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

/** The people on file at one customer, as the record keeps them. Throws with the reason. */
export async function readClientPeople(customerId: string): Promise<Array<{ id: string; name: string | null; email: string | null }>> {
  const rows = await withSupabaseRetry(async () => supabase.from('customer_contact_persons').select('id, name, email').eq('customer_id', customerId).order('name').limit(200), 'read who is on file at the client')
  return (rows ?? []) as unknown as Array<{ id: string; name: string | null; email: string | null }>
}

/** A file as base64, a piece at a time so a large packet never overruns the call stack. */
export async function base64OfBlob(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  const STEP = 0x8000
  for (let i = 0; i < bytes.length; i += STEP) bin += String.fromCharCode(...bytes.subarray(i, i + STEP))
  return btoa(bin)
}

export type SendProofInput = {
  contactId: string
  developmentId: string | null
  siteName: string | null
  title: string
  fileName: string
  signedCopies: number
  blob: Blob
}

/** Send the packet. Answers who it went to, as the function read them. Throws with the function's own reason. */
export async function sendProofToClient(input: SendProofInput): Promise<{ to: string; toName: string }> {
  const { data: sess } = await supabase.auth.getSession()
  const jwt = sess.session?.access_token
  if (!jwt) throw new Error('Not signed in.')
  const res = await fetch(`${supabaseUrl}/functions/v1/send-site-proof-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, apikey: anonKey },
    body: JSON.stringify({
      customer_contact_person_id: input.contactId,
      ...(input.developmentId ? { development_id: input.developmentId } : {}),
      site_name: (input.siteName ?? '').trim(),
      title: input.title,
      file_name: input.fileName,
      signed_copies: input.signedCopies,
      pdf_base64: await base64OfBlob(input.blob),
    }),
  })
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; to?: string; to_name?: string; error?: string }
  if (!res.ok || json.ok !== true) throw new Error(json.error || 'The packet was not sent.')
  return { to: json.to ?? '', toName: json.to_name ?? '' }
}
