/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The office is told when an outside company signs, the reads and the send (punch list #439, gap 10). Called by
 * `accept-contract` once the signature row has committed. Best effort: a signature never fails, and never waits
 * long, because nobody could be told. What is said and to whom is `paperSignedNotice.ts`, pure and tested under vitest.
 *
 * The sender is read from the kept copy of the *Please sign* email: `sent_documents` keeps who pressed **Send email**
 * for each paper (`personSigningSentCopy`). The newest one wins, so a paper sent again tells whoever sent it last.
 * The notice is staff mail: it is logged and never filed as a sent copy.
 */
import { CONTRACT_SIGNING_EMAIL_COMPANY, formatYmdForContractEmail } from './contractSigningEmail.ts'
import { EMAIL_FROM } from './emailFrom.ts'
import { PAPER_SIGNED_NOTICE_EMAIL_TYPE, buildPaperSignedNotice, noticeRecipient, paperSignedNoticeDue, type PaperSignedNoticeOutcome } from './paperSignedNotice.ts'
import { paperWord, partyFileWords } from './paperSigner.ts'
import type { SignedPaperRow } from './personPaperSignedCopy.ts'
import { sendEmailViaResend } from './resendSendEmail.ts'

type Admin = any

/** Tell whoever sent the paper that it is signed. Never throws: every way it can fail is an outcome. */
export async function sendPaperSignedNotice(admin: Admin, row: SignedPaperRow, resendKey: string | null | undefined, origin: string): Promise<PaperSignedNoticeOutcome> {
  try {
    if (!paperSignedNoticeDue(row)) return { told: false, reason: 'not_due' }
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
    if (!sentBy) return { told: false, reason: 'no_sender' }
    const { data: user } = await admin.from('users').select('name, email, archived_at').eq('id', sentBy).maybeSingle()
    const who = noticeRecipient(user as { email?: string | null; archived_at?: string | null } | null)
    if (!('to' in who)) return { told: false, reason: who.reason }
    if (!resendKey) return { told: false, reason: 'no_mail_key' }
    const mail = buildPaperSignedNotice({
      company: partyFileWords(row),
      documentName: row.document_name,
      signerName: paperWord(row.signer_printed_name) ?? paperWord(row.signer_name) ?? '',
      signerTitle: paperWord(row.signer_title),
      signedLabel: formatYmdForContractEmail(row.signed_at) ?? '',
      siteAddress: paperWord(row.site_address),
      senderName: ((user as { name?: string | null } | null)?.name ?? '').trim(),
      agreementsUrl: `${origin.replace(/\/$/, '')}/documents?tab=agreements`,
      ourName: CONTRACT_SIGNING_EMAIL_COMPANY,
    })
    const r = await sendEmailViaResend(who.to, mail.subject, mail.text, mail.html, resendKey, { from: EMAIL_FROM, emailType: PAPER_SIGNED_NOTICE_EMAIL_TYPE })
    return r.success ? { told: true, to: who.to } : { told: false, reason: 'failed', detail: r.error }
  } catch (e) {
    return { told: false, reason: 'failed', detail: String((e as { message?: unknown } | null)?.message ?? e) }
  }
}
