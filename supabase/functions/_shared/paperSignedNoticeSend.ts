/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The office is told when an outside company signs, the reads and the send (punch list #439, gap 10). Called by
 * `accept-contract` once the signature row has committed. Best effort: a signature never fails, and never waits
 * long, because nobody could be told. What is said and to whom is `paperSignedNotice.ts`, pure and tested under vitest.
 *
 * The sender is read from the kept copy of the *Please sign* email: `sent_documents` keeps who pressed **Send email**
 * for each paper (`personSigningSentCopy`). The newest one wins, so a paper sent again tells whoever sent it last.
 * The notice is staff mail: it is logged and never filed as a sent copy.
 *
 * Since punch list #458 a link made by hand keeps its maker on the paper's own row (`paperLinkMaker.ts`), and that
 * person is told in the sender's place, whoever the paper is with. Whoever is told gets a push beside the email,
 * through their own hours (`pushHoursSend.ts`): the push needs no address, and the email needs no device.
 *
 * A paper off a signing code follows the pick of whoever showed the code (step 7, `signingCodeTell.ts`): a push, an
 * email, both or neither, and the email in the push's place when the push finds no device. Every other paper is told
 * both ways, as before.
 */
import { CONTRACT_SIGNING_EMAIL_COMPANY, formatYmdForContractEmail } from './contractSigningEmail.ts'
import { EMAIL_FROM } from './emailFrom.ts'
import { paperSignedTeller, readPaperLinkMaker } from './paperLinkMaker.ts'
import { PAPER_SIGNED_NOTICE_EMAIL_TYPE, buildPaperSignedNotice, buildPaperSignedPush, noticeRecipient, paperSignedNoticeDue, type PaperSignedNoticeOutcome, type PaperSignedPushOutcome } from './paperSignedNotice.ts'
import { paperWord, partyFileWords } from './paperSigner.ts'
import type { SignedPaperRow } from './personPaperSignedCopy.ts'
import { sendPushHonouringHours } from './pushHoursSend.ts'
import { noticeEmailGoes, noticePlan, readPaperCodeTell } from './signingCodeTell.ts'
import { sendEmailViaResend } from './resendSendEmail.ts'
import { webPushSender } from './webPushSend.ts'

type Admin = any

/**
 * The push beside the email (punch list #458), through the person's own hours: off, it is held for the Dashboard and
 * nothing is pushed. Never throws.
 */
async function pushPaperSigned(admin: Admin, userId: string, who: string, row: SignedPaperRow): Promise<PaperSignedPushOutcome> {
  try {
    const push = buildPaperSignedPush({ who, documentName: row.document_name, paperId: row.id })
    const result = await sendPushHonouringHours(admin, { userIds: [userId], title: push.title, body: push.body, url: push.url, tag: push.tag, templateType: push.templateType }, webPushSender(admin, 'accept-contract'))
    if (result.held.length > 0) return 'held'
    return result.devices > 0 ? 'sent' : 'no_device'
  } catch (e) {
    console.error('signed push', row.id, e)
    return 'failed'
  }
}

/** Tell whoever sent the paper, or made its link, that it is signed. Never throws: every way it can fail is an outcome. */
export async function sendPaperSignedNotice(admin: Admin, row: SignedPaperRow, resendKey: string | null | undefined, origin: string): Promise<PaperSignedNoticeOutcome> {
  try {
    // A link made by hand keeps its maker on the paper's own row (punch list #458); that link is the one that works.
    const linkMadeBy = await readPaperLinkMaker(admin, row.id)
    if (!paperSignedNoticeDue(row, linkMadeBy != null)) return { told: false, reason: 'not_due' }
    const { data: sent } = await admin
      .from('sent_documents')
      .select('sent_by')
      .eq('source_table', 'person_contract_documents')
      .eq('source_id', row.id)
      .eq('kind', 'person_contract')
      .not('sent_by', 'is', null)
      .order('sent_at', { ascending: false })
      .limit(1)
    const sentBy = ((sent ?? []) as Array<{ sent_by: string | null }>)[0]?.sent_by ?? null
    const teller = paperSignedTeller({ linkMadeBy, sentBy })
    if (!teller) return { told: false, reason: 'no_sender' }
    const { data: user } = await admin.from('users').select('name, email, archived_at').eq('id', teller.userId).maybeSingle()
    const who = noticeRecipient(user as { email?: string | null; archived_at?: string | null } | null)
    // Who signed, for the subject and the push: the company of an outside party's paper, else the person it is with.
    const company = partyFileWords(row) || paperWord(row.person_name) || ''
    // The push goes to an account that is still here, with or without an address to email.
    const here = user != null && !('reason' in who && who.reason !== 'no_address')
    // A paper off a code follows its shower's pick; any other paper is told both ways (null).
    const plan = noticePlan(teller.by === 'link' ? await readPaperCodeTell(admin, row.id, teller.userId) : null)
    const push = here && plan.push ? await pushPaperSigned(admin, teller.userId, company, row) : undefined
    if (!noticeEmailGoes(plan, push)) return { told: false, reason: 'not_picked', ...(push ? { push } : {}) }
    if (!('to' in who)) return { told: false, reason: who.reason, ...(push ? { push } : {}) }
    if (!resendKey) return { told: false, reason: 'no_mail_key', ...(push ? { push } : {}) }
    const mail = buildPaperSignedNotice({
      company,
      documentName: row.document_name,
      signerName: paperWord(row.signer_printed_name) ?? paperWord(row.signer_name) ?? '',
      signerTitle: paperWord(row.signer_title),
      signedLabel: formatYmdForContractEmail(row.signed_at) ?? '',
      siteAddress: paperWord(row.site_address),
      senderName: ((user as { name?: string | null } | null)?.name ?? '').trim(),
      agreementsUrl: `${origin.replace(/\/$/, '')}/documents?tab=agreements`,
      ourName: CONTRACT_SIGNING_EMAIL_COMPANY,
      byLink: teller.by === 'link',
    })
    const r = await sendEmailViaResend(who.to, mail.subject, mail.text, mail.html, resendKey, { from: EMAIL_FROM, emailType: PAPER_SIGNED_NOTICE_EMAIL_TYPE })
    return r.success ? { told: true, to: who.to, ...(push ? { push } : {}) } : { told: false, reason: 'failed', detail: r.error, ...(push ? { push } : {}) }
  } catch (e) {
    return { told: false, reason: 'failed', detail: String((e as { message?: unknown } | null)?.message ?? e) }
  }
}
