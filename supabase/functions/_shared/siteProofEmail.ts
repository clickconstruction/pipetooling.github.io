/**
 * **Send to the client**, the email that carries a site's proof packet (punch list #439, piece 5, the owner's pick of
 * 2026-11-30: a contact picked from the customer's record, shown in a confirm before it goes). The words of the email,
 * who may send it, and what the function refuses. Pure, and tested under vitest; the send is
 * `send-site-proof-email/index.ts`.
 *
 * The packet is the PDF the office downloads: the list of every company bound for the site, then the signed copies.
 * It is drawn on the office's own screen and handed to the function, which reads who it goes to from the customer's
 * own record and never from the request.
 */

/** The kind the email is logged and kept under: the same as a print and a download of the packet. */
export const SITE_PROOF_EMAIL_KIND = 'site_proof_packet'

/** The roles that send a paper, and so send its proof. An estimator reads the packet and never sends it. */
const SENDERS = new Set(['dev', 'master_technician', 'assistant', 'controller'])

export type SiteProofCaller = { role?: string | null; read_only?: boolean | null; is_digital_twin?: boolean | null }

/** Why a caller may not send the packet, in words; null when they may. */
export function siteProofSendRefusal(caller: SiteProofCaller | null | undefined): string | null {
  if (!caller || !SENDERS.has(String(caller.role ?? ''))) return 'Only the office sends a site’s proof to its client.'
  if (caller.is_digital_twin === true) return 'A digital twin does not send a site’s proof.'
  if (caller.read_only === true) return 'This account is in training mode and cannot send.'
  return null
}

/** The most the packet may weigh as base64, a little under what one email carries. */
export const SITE_PROOF_MAX_BASE64_CHARS = 9_000_000

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Whether an address on file can be written to. */
export function siteProofAddressOk(email: string | null | undefined): boolean {
  return EMAIL.test((email ?? '').trim())
}

/** A file name a mail client shows: no path, no control character, and always a .pdf. */
export function siteProofFileName(raw: unknown): string {
  const base = String(raw ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'The proof.pdf'
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`
}

export type SiteProofEmailInput = {
  /** Our company, as the client knows it. */
  company: string
  /** The person at the client the email is written to. */
  contactName: string
  /** The site's name or address, as the packet's own page says it. '' when it has none. */
  siteName: string
  /** How many signed copies the PDF carries after its list. */
  signedCopies: number
  /** Who pressed send, for the last line. '' leaves it off. */
  senderName: string
  /** A line the office typed, put first. '' leaves it off. */
  note: string
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** *1 signed copy is* / *3 signed copies are*. */
function copiesWords(n: number): string {
  if (n <= 0) return 'No signed copy is attached yet: the PDF is the list alone.'
  return n === 1 ? 'The PDF is the list, then the 1 signed copy.' : `The PDF is the list, then the ${n} signed copies.`
}

/** The email's subject: *Who signed for Old Quarry Ranch, from Click Plumbing*. */
export function siteProofEmailSubject(input: Pick<SiteProofEmailInput, 'company' | 'siteName'>): string {
  const site = input.siteName.trim()
  const from = input.company.trim()
  return `${site ? `Who signed for ${site}` : 'Who signed for your site'}${from ? `, from ${from}` : ''}`.slice(0, 200)
}

/** The email, as plain words and as HTML: a greeting, what is attached, and who to answer. */
export function buildSiteProofEmail(input: SiteProofEmailInput): { subject: string; text: string; html: string } {
  const name = input.contactName.trim()
  const site = input.siteName.trim()
  const lines = [
    name ? `Hello ${name},` : 'Hello,',
    ...(input.note.trim() ? [input.note.trim().slice(0, 2000)] : []),
    `Attached is the list of every outside company that has signed our secrecy agreement for ${site || 'your site'}, with who signed and the day.`,
    copiesWords(input.signedCopies),
    'A company we have asked and that has not signed yet is listed too.',
    'Reply to this email with any question.',
    ...(input.senderName.trim() || input.company.trim() ? [[input.senderName.trim(), input.company.trim()].filter(Boolean).join(', ')] : []),
  ]
  return {
    subject: siteProofEmailSubject(input),
    text: lines.join('\n\n'),
    html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
  }
}
