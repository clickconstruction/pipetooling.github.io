/**
 * **Email the signed copy…**, the read and the send (punch list #458, call 15). The read is the caller's own, so the
 * table's policy answers it. The send is `person-paper-pdf` with `email_to`, which refuses in its own words.
 */
import { supabase } from '../supabase'
import type { SignedCopyFacts } from './signedCopyEmail'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

/** The paper's facts for the press, or null for a paper the reader is not answered. */
export async function readSignedCopyFacts(documentId: string): Promise<SignedCopyFacts | null> {
  const { data, error } = await supabase.from('person_contract_documents').select('status, doc_type, signer_email, signer_phone, signed_copy_sent_at').eq('id', documentId).maybeSingle()
  if (error) throw error
  if (!data) return null
  return { status: data.status, docType: data.doc_type, email: data.signer_email, mobile: data.signer_phone, sentAt: data.signed_copy_sent_at }
}

/** Email the copy. Answers the address it went to and when; throws with the function's reason when it did not go. */
export async function emailSignedCopy(documentId: string, to: string): Promise<{ to: string; sentAt: string }> {
  const { data: sess } = await supabase.auth.getSession()
  const jwt = sess.session?.access_token
  if (!jwt) throw new Error('Not signed in.')
  const res = await fetch(`${supabaseUrl}/functions/v1/person-paper-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, apikey: anonKey },
    body: JSON.stringify({ person_contract_document_id: documentId, email_to: to }),
  })
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; emailed?: boolean; to?: string; sent_at?: string; error?: string }
  // A function older than this press answers a link and emails nothing: say so, never a false *emailed*.
  if (!res.ok || !json.emailed) throw new Error(json.error || 'The copy could not be emailed right now. Try again.')
  return { to: json.to ?? to, sentAt: json.sent_at ?? new Date().toISOString() }
}
