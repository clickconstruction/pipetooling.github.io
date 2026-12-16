/**
 * The office is told when an outside company signs (punch list #439, the road to a vendor's signed NDA, gap 10).
 * Until now a vendor signed and nobody on our side heard of it: the signer got their copy, and the paper's line
 * turned signed for whoever looked. This is the short email to whoever pressed **Send email** on that paper.
 *
 * Which paper: an agreement filed under an outside party, the supply house, customer, trade company or typed name a
 * paper is sent to from Documents → Agreements or a site's page. A teammate's or a roster sub's own paper is the job
 * gate's, and its roster already says who signed.
 *
 * Who is told: the sender, read from the kept copy of the *Please sign* email (`sent_documents.sent_by`). Since punch
 * list #458 a paper handed over as a link, or whose email did not go, keeps who made the link on its own row
 * (`paperLinkMaker.ts`), and that person is told, whoever the paper is with. They get a push beside the email.
 *
 * Also here, for the signer's page: what became of the signer's own copy, as three plain states (finding 516).
 *
 * Pure and dependency-free: the app's catalog draws its sample from here.
 */
import { isPartyPaperName } from './paperSigner.ts'

/** The email type stamped on `email_send_log` (the email catalog's id). */
export const PAPER_SIGNED_NOTICE_EMAIL_TYPE = 'contract_signed_notice'

/** A signed paper as far as the notice reads it. */
export interface PaperSignedNoticeRow {
  status?: string | null
  doc_type?: string | null
  person_name?: string | null
}

/**
 * True when someone is told: a signed agreement of an outside party, or any signed agreement whose signing link was
 * made by hand (`byHand`, punch list #458). Whoever shows a link or a code asked to hear of it, whoever the paper is
 * with; a teammate's or a sub's own paper that went by email alone is still the job gate's.
 */
export function paperSignedNoticeDue(row: PaperSignedNoticeRow, byHand = false): boolean {
  return row.status === 'signed' && (row.doc_type ?? 'agreement') === 'agreement' && (byHand || isPartyPaperName(row.person_name))
}

/** Why nobody was told, or that someone was. */
export type PaperSignedNoticeOutcome =
  | { told: true; to: string; push?: PaperSignedPushOutcome }
  | { told: false; reason: 'not_due' | 'no_sender' | 'sender_gone' | 'no_address' | 'no_mail_key' | 'not_picked' | 'failed'; detail?: string; push?: PaperSignedPushOutcome }

/** What became of the push beside the email: it reached a device, it is held for their hours, they have no device, or it failed. */
export type PaperSignedPushOutcome = 'sent' | 'held' | 'no_device' | 'failed'

/** The push's kind, as `notification_history.template_type` keeps it. */
export const PAPER_SIGNED_PUSH_TYPE = 'paper_signed'

/** The push as the sender hands it on. */
export interface PaperSignedPush {
  title: string
  body: string
  url: string
  tag: string
  templateType: typeof PAPER_SIGNED_PUSH_TYPE
}

/**
 * The push to whoever sent the paper or made its link (punch list #458): who signed, what, and where the signed copy
 * is. It names no site: a push shows on a locked screen, and a site may be a secret one. `who` is the company for an
 * outside party's paper, else the person the paper is with.
 */
export function buildPaperSignedPush(input: { who: string; documentName: string; paperId: string }): PaperSignedPush {
  const who = one(input.who) || 'Someone'
  const doc = one(input.documentName) || 'A paper'
  return { title: `${who} signed`, body: `${doc}. The signed copy is on Agreements.`, url: '/documents?tab=agreements', tag: `paper-signed-${input.paperId}`, templateType: PAPER_SIGNED_PUSH_TYPE }
}

/** The sender as the notice needs them: an account that is still here, with an address. Null says why not. */
export function noticeRecipient(user: { email?: string | null; archived_at?: string | null } | null | undefined): { to: string } | { reason: 'no_sender' | 'sender_gone' | 'no_address' } {
  if (!user) return { reason: 'no_sender' }
  if ((user.archived_at ?? '').trim()) return { reason: 'sender_gone' }
  const to = (user.email ?? '').trim()
  return to.length >= 3 && to.indexOf('@') > 0 ? { to } : { reason: 'no_address' }
}

export interface PaperSignedNoticeInput {
  /** The company that signed, as the paper keeps its name. */
  company: string
  documentName: string
  /** Who signed, as they printed their name, and their title when the paper has one. */
  signerName: string
  signerTitle: string | null
  /** The day it was signed, in words. */
  signedLabel: string
  /** The site's address as the paper keeps it, when the paper names an address. */
  siteAddress: string | null
  /** The sender's own name, for the greeting. */
  senderName: string
  /** Documents → Agreements, where the signed line and its copy are. */
  agreementsUrl: string
  /** Our own name, for the foot. */
  ourName: string
  /** True when the reader is told because they made the paper's signing link by hand, and not because they emailed it (punch list #458). */
  byLink?: boolean
}

export interface PaperSignedNotice {
  subject: string
  text: string
  html: string
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const one = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim()

/** The foot's reason, by how the reader came to be told. */
export const PAPER_SIGNED_WHY = { email: 'You are told because you sent this paper.', link: 'You are told because you made this paper’s signing link.' } as const

/** The email. Short on purpose: it says who signed what, and where the signed copy is. */
export function buildPaperSignedNotice(input: PaperSignedNoticeInput): PaperSignedNotice {
  const company = one(input.company) || 'An outside company'
  const doc = one(input.documentName) || 'a paper'
  const first = one(input.senderName).split(' ')[0] ?? ''
  const hello = first ? `${first},` : 'Hello,'
  const day = one(input.signedLabel)
  const subject = `${company} signed ${doc}`
  const signed = day ? `${company} signed ${doc} on ${day}.` : `${company} signed ${doc}.`
  const signer = one(input.signerName)
  const title = one(input.signerTitle)
  // A person's own paper names them twice: the signer is said again only when it is someone else, or carries a title.
  const sameName = signer.toLowerCase() === company.toLowerCase()
  const who = signer && !(sameName && !title) ? (title ? `${signer} signed, as ${title}.` : `${signer} signed.`) : ''
  const site = one(input.siteAddress)
  const where = site ? `The paper is for the site at ${site}.` : ''
  const open = 'The signed copy is on the paper’s line under Documents, on the Agreements tab.'
  const url = one(input.agreementsUrl)
  const text = [one(input.ourName), '', hello, '', [signed, who, where].filter(Boolean).join(' '), '', open, ...(url ? [url] : [])].join('\n')

  const ink = '#16283c'
  const paper = '#f6f3ec'
  const muted = '#5a6b7e'
  const hair = '#ddd6c8'
  const copper = '#9a5b2b'
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;"
  const line = (words: string) => (words ? `<p style="${font}font-size:15px;line-height:1.55;color:${ink};margin:10px 0 0">${esc(words)}</p>` : '')
  const html =
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /><meta name="color-scheme" content="light only" /></head>` +
    `<body style="margin:0;padding:0;background:${paper}">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${paper}"><tr><td align="center" style="padding:20px 12px 28px">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="max-width:560px;width:100%"><tr><td style="padding:0 6px;${font}">` +
    `<div style="font-size:26px;font-weight:900;letter-spacing:-0.03em;line-height:1;color:${ink}">CLICK<span style="color:${copper}">.</span></div>` +
    `<div style="height:3px;background:${ink};margin:12px 0 0;font-size:0;line-height:0">&nbsp;</div>` +
    `<div style="font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${copper};margin-top:20px">Signed</div>` +
    `<h1 style="${font}font-size:22px;font-weight:800;line-height:1.2;margin:4px 0 0;color:${ink}">${esc(company)}</h1>` +
    `<p style="${font}font-size:15px;line-height:1.55;color:${ink};margin:18px 0 0">${esc(hello)}</p>` +
    line([signed, who].filter(Boolean).join(' ')) +
    line(where) +
    line(open) +
    (url ? `<p style="${font}font-size:15px;line-height:1.55;margin:14px 0 0"><a href="${esc(url)}" style="color:${ink};font-weight:700">Open Agreements</a></p>` : '') +
    `<div style="height:1px;background:${hair};margin:18px 0 10px;font-size:0;line-height:0">&nbsp;</div>` +
    `<p style="${font}font-size:12px;color:${muted};margin:0;line-height:1.5">${input.byLink ? PAPER_SIGNED_WHY.link : PAPER_SIGNED_WHY.email} ${esc(one(input.ourName))}</p>` +
    `</td></tr></table></td></tr></table></body></html>`
  return { subject, text, html }
}

/**
 * What became of the signer's own copy, for the page they are left on (finding 516): `sent` when it went, `not_sent`
 * when none goes or the send failed, `pending` when the signature answered before the send was known. The page says
 * a copy was emailed only for `sent`.
 */
export type SignedCopyAnswer = 'sent' | 'not_sent' | 'pending'

/** `outcome` is the send's own answer, null when the wait for it ran out, and `'none'` for a paper that is never emailed. */
export function signedCopyAnswer(outcome: { sent: boolean } | null | 'none'): SignedCopyAnswer {
  if (outcome === 'none') return 'not_sent'
  if (outcome === null) return 'pending'
  return outcome.sent ? 'sent' : 'not_sent'
}
