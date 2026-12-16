/**
 * A signed paper's own PDF, for the proof's packet (punch list #439, piece 5, part 5b). For a paper of words it is the
 * PDF **Open the PDF** opens on the paper's record: `person-paper-pdf` answers a short-lived link, and the file is read
 * from it. For a form it is the filled form, the one **Open signed PDF** opens: `open-contract-form-pdf` answers the
 * same kind of link. Which one is asked is the paper's own row: a form keeps its template's id.
 *
 * The packet is a file made to hand to a client (finding 576), so a paper's copy is asked *for a client*: the function
 * draws it without the signer's network address and hands the file itself back. A function that answers a link in
 * its place, as one not yet deployed does, is read as before, so the packet is never short a copy for it.
 *
 * A form's page says nothing of how it was signed (finding 574), so its row's consent is read for the list to say.
 *
 * Each function has its own gate. A refusal comes back in its own words (a paper with no words has no PDF, a role the
 * form's gate turns away), and the caller holds that copy with them and goes on to the next.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { formSignedWords, makeProofCopyFetch, type ProofCopyFetch, type ProofCopyFunction, type ProofCopyOpened } from './siteProofPdf'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

async function isForm(paperId: string): Promise<boolean> {
  const row = await withSupabaseRetry(async () => supabase.from('person_contract_documents').select('form_template_id').eq('id', paperId).maybeSingle(), 'read the signed paper')
  return Boolean((row as { form_template_id?: string | null } | null)?.form_template_id)
}

/** How a form was signed, from what its row kept at signing. Null when it kept no consent. */
async function formSignedHow(paperId: string): Promise<string | null> {
  const row = await withSupabaseRetry(async () => supabase.from('person_contract_documents').select('signer_consented_at, signer_signature_storage_path').eq('id', paperId).maybeSingle(), 'read how the form was signed')
  const r = row as { signer_consented_at?: string | null; signer_signature_storage_path?: string | null } | null
  return formSignedWords({ consentedAt: r?.signer_consented_at ?? null, drawn: Boolean((r?.signer_signature_storage_path ?? '').trim()) })
}

async function openLink(fn: ProofCopyFunction, paperId: string): Promise<ProofCopyOpened> {
  const { data: sess } = await supabase.auth.getSession()
  const jwt = sess.session?.access_token
  if (!jwt) throw new Error('Not signed in.')
  const res = await fetch(`${supabaseUrl}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, apikey: anonKey },
    // A paper's copy is asked for a client. The form's function takes no such word: a filled form prints no address.
    body: JSON.stringify({ person_contract_document_id: paperId, ...(fn === 'person-paper-pdf' ? { for_client: true } : {}) }),
  })
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string; client_copy?: boolean; pdf_base64?: string }
  if (res.ok && json.client_copy === true && typeof json.pdf_base64 === 'string' && json.pdf_base64) return { pdfBase64: json.pdf_base64 }
  if (!res.ok || !json.url) throw new Error(json.error || 'Its PDF could not be opened.')
  return json.url
}

async function readFile(url: string): Promise<Blob> {
  const file = await fetch(url)
  if (!file.ok) throw new Error('Its PDF could not be read just now.')
  return await file.blob()
}

export const fetchSignedCopy: ProofCopyFetch = makeProofCopyFetch({ isForm, openLink, readFile, formSignedHow })
