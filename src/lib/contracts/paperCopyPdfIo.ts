/**
 * A copy's PDF, asked from `person-paper-pdf` (the contract editor's design, pick 9). A signed paper answers a
 * short-lived link to the PDF kept for it. A paper that is out and not signed answers the file itself, drawn as it
 * went and kept nowhere (v2.8985). A refusal comes back in the function's own words. Reads only.
 */
import { supabase } from '../supabase'
import type { HeldPdfWindow } from './pdfWindow'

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

/** What became of a PDF handed to the reader. `held-back` carries the link, for the caller to draw as a press. */
export type PaperCopyPdfHanded = { kind: 'opened' } | { kind: 'saved'; fileName: string } | { kind: 'held-back'; url: string }

/**
 * Hand the reader a PDF: a link goes to the tab that was held open for it at the press (finding 624), and a file is
 * saved under its name. A tab opened here, after the ask was awaited, is one a browser holds back, so none is: with
 * no tab to point, the answer is `held-back` and the caller draws the link.
 */
export function handPaperCopyPdf(pdf: PaperCopyPdf, held: HeldPdfWindow | null): PaperCopyPdfHanded {
  if (pdf.kind === 'link') return held?.go(pdf.url) ? { kind: 'opened' } : { kind: 'held-back', url: pdf.url }
  // A file needs no tab.
  held?.close()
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
  return { kind: 'saved', fileName: pdf.fileName }
}
