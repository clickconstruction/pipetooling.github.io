/**
 * The sent copy of a paper a person started off a signing code (call S7-1, the owner's answer of 2026-12-02: *File a
 * sent copy*). Pure: what is kept, with no clock and no network. The reads and the writes are
 * `signingCodeSentCopyFile.ts`.
 *
 * Until now a paper off a code showed on Documents → Agreements and in Needs you, and nothing was filed under Sent
 * copies, where every paper the office emails is kept. The rule: **one sent copy, in the name of whoever showed the
 * code, filed when the person starts the paper.**
 *
 *   - **The kind is the paper's own.** `person_contract`, the kind of the *Please sign* email's copy
 *     (`personSigningSentCopy`), with the paper's row as its source. It went as a `link`, the way the table already
 *     knows, and never as an `email`: none is sent.
 *   - **Who sent it** is whoever showed the code (`signing_codes.shown_by`). The table's own trigger writes their name.
 *   - **To whom** is the name the person typed, and the company they sign for when they typed one.
 *   - **What is kept** is the paper as the person was shown it: its name, who started it and when, then its words as
 *     the paper's row keeps them, with their blanks filled as the signer's page fills them. A paper that is a form or
 *     a link has no words of its own, and its copy says which it is.
 *   - **One copy a paper.** The copy's id is made from the paper's id (`signingCodeCopyIdFrom`), so the table's own
 *     key refuses a second one, whatever races.
 *   - **Which code** is kept beside the copy (`source_snapshot.signing_code_id`), so the list can say the paper was
 *     started off a code and not sent.
 *
 * Tested under vitest (`src/lib/contracts/signingCodeSentCopy.test.ts`).
 */
import { APP_CALENDAR_TZ } from './appTimeZone.ts'
import { paperWord } from './paperSigner.ts'

/** `sent_documents.kind`: a person's paper, as the *Please sign* email's copy names it. Never changed once rows exist. */
export const SIGNING_CODE_COPY_KIND = 'person_contract'
/** `sent_documents.how`: the person was handed a signing link by the code. No email went. */
export const SIGNING_CODE_COPY_HOW = 'link'
/** The private bucket every sent copy lives in. */
export const SIGNING_CODE_COPY_BUCKET = 'sent-documents'
/** The table the copy names as its source. */
export const SIGNING_CODE_COPY_SOURCE = 'person_contract_documents'

/** A paper off a code, as far as its copy reads it. */
export interface CodePaperForCopy {
  id: string
  document_name?: string | null
  signing_body_html?: string | null
  signing_body_format?: string | null
  canonical_document_url?: string | null
  form_template_id?: string | null
  signer_name?: string | null
  signer_title?: string | null
  signing_for?: string | null
  party_name?: string | null
  /** When the paper was started: the copy's own time, so a copy filed late still says when the paper went out. */
  sent_at?: string | null
  signing_code_id?: string | null
}

/**
 * The columns the copy reads off the paper's row: its own, then the ones the blanks files read
 * (`blankValuesNow`, `paperBlanksFrom`), so a paper that holds blanks takes no second read of its row.
 */
export const CODE_PAPER_COPY_COLUMNS =
  'id, document_name, signing_body_html, signing_body_format, canonical_document_url, form_template_id, signer_name, signer_title, signing_for, party_name, sent_at, signing_code_id, person_name, job_required_paper_id, site_address_key, site_development_id, site_address, site_prints_address'

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const uuidOrNull = (v: unknown): string | null => (typeof v === 'string' && UUID_SHAPE.test(v.trim()) ? v.trim().toLowerCase() : null)

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The token of a walk-up's signing link, as `acceptUrl` writes it: 64 hex characters in `t`. Null for anything else. */
export function acceptUrlToken(url: unknown): string | null {
  if (typeof url !== 'string') return null
  const found = /[?&]t=([0-9a-f]{64})(?:[&#]|$)/i.exec(url)
  return found ? found[1]!.toLowerCase() : null
}

/** What a paper's copy id is hashed from. One paper, one seed. */
export function signingCodeCopySeed(paperId: string): string {
  return `signing-code-sent-copy:${paperId.trim().toLowerCase()}`
}

/**
 * A copy's id from the SHA-256 of its paper's seed, in hex: the first 32 characters, marked as a made id (version 8)
 * in the standard layout. The same paper always gets the same id, so a second copy of it meets the table's own key.
 * Null when the hash is not one.
 */
export function signingCodeCopyIdFrom(hashHex: string): string | null {
  const h = (hashHex ?? '').trim().toLowerCase()
  if (!/^[0-9a-f]{32,}$/.test(h)) return null
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

/** Who the copy went to: the name the person typed, and the company they sign for when it is another name. */
export function codeCopyRecipient(paper: Pick<CodePaperForCopy, 'signer_name' | 'signing_for' | 'party_name'>): string {
  const signer = paperWord(paper.signer_name) ?? paperWord(paper.party_name) ?? ''
  const forWhom = paperWord(paper.signing_for)
  return forWhom && forWhom.toLowerCase() !== signer.toLowerCase() ? [signer, forWhom].filter(Boolean).join(', ') : signer
}

/** A moment in the company's own time, as the copy's head says it: `Dec 2, 2026, 2:14 PM`. Empty when it is no moment. */
export function codeCopyStartedWords(iso: string | null | undefined): string {
  const d = new Date(iso ?? '')
  if (Number.isNaN(d.getTime())) return ''
  // formatToParts, not format(): the spaces a build of ICU writes differ, and the copy's bytes should not.
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d)
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${g('month')} ${g('day')}, ${g('year')}, ${g('hour')}:${g('minute')} ${g('dayPeriod')}`.trim()
}

/** The words under the head for each shape of paper. */
export const CODE_COPY_WORDS = {
  how: 'Started off a signing code. No email was sent.',
  form: 'This paper is a form. The person fills it in and signs it on its signing page.',
  link: 'This paper is read at the address below and signed on its signing page.',
  none: 'This paper kept no words of its own.',
} as const

/**
 * The page the office opens: a grey head (the paper, who started it, for whom, when and how), then the paper as the
 * person was shown it. `words` is the paper's body with its blanks filled, or null to read the row's own. The head
 * goes inside the words' own `<body>` when they have one, so a whole document stays one document.
 */
export function signingCodeCopyHtml(paper: CodePaperForCopy, words: string | null = null): string {
  const line = (label: string, value: string): string => (value ? `<div><b>${label}</b> ${esc(value)}</div>` : '')
  const name = paperWord(paper.document_name) ?? 'Paper'
  const signer = paperWord(paper.signer_name) ?? paperWord(paper.party_name) ?? ''
  const title = paperWord(paper.signer_title)
  const forWhom = paperWord(paper.signing_for)
  const head =
    `<div style="font:13px/1.5 system-ui,sans-serif;color:#374151;background:#f3f4f6;border-bottom:1px solid #d1d5db;padding:10px 14px;margin:0 0 12px">` +
    line('Paper', name) +
    line('Started by', title ? `${signer}, ${title}` : signer) +
    line('Signing for', forWhom && forWhom.toLowerCase() !== signer.toLowerCase() ? forWhom : '') +
    line('Started', codeCopyStartedWords(paper.sent_at)) +
    line('How', CODE_COPY_WORDS.how) +
    `</div>`

  const body = ((words ?? paper.signing_body_html ?? '') as string).trim() ? ((words ?? paper.signing_body_html) as string) : ''
  const link = (paper.canonical_document_url ?? '').trim()
  const note = (says: string): string => `<p style="font:15px/1.55 system-ui,sans-serif;color:#111827;margin:0 0 10px">${esc(says)}</p>`
  let shown: string
  if (body) {
    const html = ((paper.signing_body_format ?? 'html').trim().toLowerCase() || 'html') === 'html'
    if (html) {
      const open = /<body[^>]*>/i.exec(body)
      if (open) return body.slice(0, open.index + open[0].length) + head + body.slice(open.index + open[0].length)
      shown = body
    } else {
      // Markdown or plain words: kept as written, never run as a page.
      shown = `<div style="font:15px/1.55 system-ui,sans-serif;color:#111827;white-space:pre-wrap">${esc(body)}</div>`
    }
  } else if (link) {
    shown = note(CODE_COPY_WORDS.link) + `<p style="font:15px/1.55 system-ui,sans-serif;margin:0;word-break:break-all">${esc(link)}</p>`
  } else {
    shown = note(paper.form_template_id ? CODE_COPY_WORDS.form : CODE_COPY_WORDS.none)
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(name)}</title></head><body style="margin:0">${head}<div style="padding:0 14px 14px">${shown}</div></body></html>`
}

/** Where a copy's page lives in the bucket: `<row id>/copy.html`, as an email's copy does. */
export function signingCodeCopyPath(copyId: string): string {
  return `${copyId}/copy.html`
}

/**
 * The `sent_documents` row, shaped as an email's copy is (`sentEmailRow`) with the three things that differ: it went
 * as a link, it names no address and no subject, and it says which code. `stored` is null when the page could not be
 * kept: the row still says the paper was started. Null when the paper is not one off a code, or an id is not an id.
 */
export function signingCodeCopyRow(
  copyId: string,
  paper: CodePaperForCopy,
  shownBy: string | null | undefined,
  stored: { path: string; hash: string; bytes: number } | null,
): Record<string, unknown> | null {
  const id = uuidOrNull(copyId)
  const paperId = uuidOrNull(paper.id)
  const codeId = uuidOrNull(paper.signing_code_id)
  if (!id || !paperId || !codeId) return null
  const startedAt = new Date(paper.sent_at ?? '')
  return {
    id,
    kind: SIGNING_CODE_COPY_KIND,
    title: (paperWord(paper.document_name) ?? 'Paper').slice(0, 300),
    how: SIGNING_CODE_COPY_HOW,
    recipient_name: codeCopyRecipient(paper).slice(0, 300),
    recipient_emails: [],
    subject: '',
    job_ids: [],
    customer_id: null,
    bid_id: null,
    person_id: null,
    source_table: SIGNING_CODE_COPY_SOURCE,
    source_id: paperId,
    copy_path: stored ? stored.path : null,
    copy_type: stored ? 'text/html' : '',
    copy_hash: stored ? stored.hash : '',
    copy_bytes: stored ? stored.bytes : null,
    attachments: [],
    resend_email_id: null,
    sent_by: uuidOrNull(shownBy),
    source_snapshot: { signing_code_id: codeId },
    // The paper's own start, so a copy filed on a later open still reads as the day the paper went out.
    ...(Number.isNaN(startedAt.getTime()) ? {} : { sent_at: startedAt.toISOString() }),
  }
}
