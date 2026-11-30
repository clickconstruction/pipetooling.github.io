/**
 * A copy's PDF, asked from `person-paper-pdf` (the contract editor's design, pick 9). A signed paper answers a
 * short-lived link to the PDF kept for it. A paper that is out and not signed answers the file itself, drawn as it
 * went and kept nowhere (v2.8985). A refusal comes back in the function's own words. Reads only.
 */
import { supabase } from '../supabase'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export type PaperCopyPdf = { kind: 'link'; url: string } | { kind: 'file'; fileName: string; base64: string }

/** Throws with the reason: not signed in, the function's refusal, or a paper with no PDF. */
export async function readPaperCopyPdf(copyId: string): Promise<PaperCopyPdf> {
  const { data: sess } = await supabase.auth.getSession()
  const jwt = sess.session?.access_token
  if (!jwt) throw new Error('Not signed in.')
  const res = await fetch(`${supabaseUrl}/functions/v1/person-paper-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, apikey: anonKey },
    body: JSON.stringify({ person_contract_document_id: copyId }),
  })
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; pdf_base64?: string; file_name?: string; error?: string }
  if (res.ok && json.url) return { kind: 'link', url: json.url }
  if (res.ok && json.pdf_base64) return { kind: 'file', fileName: (json.file_name ?? '').trim() || 'paper - as sent.pdf', base64: json.pdf_base64 }
  throw new Error(json.error || 'Its PDF could not be opened.')
}

/** Hand the reader a PDF: a link opens in a new tab, a file is saved under its name. */
export function handPaperCopyPdf(pdf: PaperCopyPdf): void {
  if (pdf.kind === 'link') {
    window.open(pdf.url, '_blank', 'noopener')
    return
  }
  const bin = atob(pdf.base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
  const href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = href
  a.download = pdf.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  // The save has the bytes by the next turn of the loop.
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
