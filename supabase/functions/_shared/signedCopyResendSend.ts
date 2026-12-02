/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * A signed copy emailed later, the fetches (punch list #458, call 15). One caller: `person-paper-pdf`, when the office
 * presses **Email the copy** on a signed paper's record.
 *
 * The same PDF and the same email the signature sends (`sendSignerCopy`), to the address the office gives. It differs
 * in three things: the address is the request's, not the paper's; a copy that already went goes again; and the sent
 * copy is filed with whoever pressed. It lives beside `personPaperSignedCopy.ts` and changes nothing in it, so the
 * signing road's own function is not touched by this press.
 */
import type { PdfLibLike } from './jobContractPdf.ts'
import { ensurePaperPdf, PAPER_PDF_BUCKET, paperPdfBase64, paperPdfForWords, type SignedPaperRow } from './personPaperSignedCopy.ts'
import { buildSignedCopyEmail, signedCopyFileName } from './personPaperSignedCopyEmail.ts'
import { paperWord } from './paperSigner.ts'
import { hasOfficeBoxes, type FormSchema } from './formSchema.ts'
import { sendEmailViaResend } from './resendSendEmail.ts'
import { EMAIL_FROM } from './emailFrom.ts'
import { mailboxWithName } from './mailboxWithName.ts'
import { PORTAL_COMPANY } from './portalCompany.ts'
import { CONTRACT_SIGNING_EMAIL_COMPANY, formatYmdForContractEmail } from './contractSigningEmail.ts'
import type { CopyResendMiss } from './signedCopyResend.ts'

type Admin = { from(table: string): any; storage: { from(bucket: string): any } }

async function bytesOf(blob: unknown): Promise<Uint8Array | null> {
  if (!blob || typeof (blob as Blob).arrayBuffer !== 'function') return null
  return new Uint8Array(await (blob as Blob).arrayBuffer())
}

/** What became of the send. `at` is the stamp the row now holds. */
export type CopyResendOutcome = { sent: true; to: string; at: string } | { sent: false; reason: CopyResendMiss; detail?: string }

/**
 * Email a signed paper's PDF to `to`. The caller has already ruled on who asks, on the paper's kind and on the
 * address. A plain or clause paper sends the PDF kept for it, made now when an older paper has none. A form sends its
 * filled PDF, and a two-party form waits for the office's half.
 */
export async function sendSignedCopyTo(admin: Admin, lib: PdfLibLike, row: SignedPaperRow, to: string, resendKey: string | null | undefined, sentBy: string): Promise<CopyResendOutcome> {
  let bytes: Uint8Array | null = null
  if (row.form_template_id) {
    const formPath = (row.form_pdf_storage_path ?? '').trim()
    if (!formPath) return { sent: false, reason: 'no_pdf' }
    const { data: tpl } = await admin.from('contract_form_templates').select('schema').eq('id', row.form_template_id).maybeSingle()
    const schema = (tpl as { schema?: FormSchema | null } | null)?.schema ?? null
    if (schema && Array.isArray(schema.boxes) && hasOfficeBoxes(schema) && !row.office_completed_at) return { sent: false, reason: 'office_step' }
    const { data } = await admin.storage.from(PAPER_PDF_BUCKET).download(formPath)
    bytes = await bytesOf(data)
  } else {
    const made = await ensurePaperPdf(admin, lib, row)
    if (!made) return { sent: false, reason: 'no_pdf' }
    bytes = made.bytes
    if (!bytes) {
      const { data } = await admin.storage.from(PAPER_PDF_BUCKET).download(made.path)
      bytes = await bytesOf(data)
    }
  }
  if (!bytes || bytes.length === 0) return { sent: false, reason: 'no_pdf' }
  if (!resendKey) return { sent: false, reason: 'no_mail_key' }

  const mail = buildSignedCopyEmail({
    documentName: row.document_name,
    signerName: paperWord(row.signer_printed_name) ?? paperWord(row.signer_name) ?? '',
    signedLabel: formatYmdForContractEmail(row.signed_at) ?? '',
    company: CONTRACT_SIGNING_EMAIL_COMPANY,
    officePhone: PORTAL_COMPANY.phone || null,
  })
  // Sent copies (docs/SENT_COPIES.md): filed under the person with its PDF, and with whoever pressed.
  const r = await sendEmailViaResend(to, mail.subject, mail.text, mail.html, resendKey, {
    from: mailboxWithName(CONTRACT_SIGNING_EMAIL_COMPANY, EMAIL_FROM),
    emailType: 'contract_signed_copy',
    attachments: [{ filename: signedCopyFileName(row.document_name), content: paperPdfBase64(bytes) }],
    file: { kind: 'person_contract', recipientName: paperPdfForWords(row) || null, personId: row.person_id, source: { table: 'person_contract_documents', id: row.id }, sentBy },
  })
  if (!r.success) return { sent: false, reason: 'failed', detail: r.error }
  const at = new Date().toISOString()
  const { error } = await admin.from('person_contract_documents').update({ signed_copy_sent_at: at }).eq('id', row.id).eq('status', 'signed')
  if (error) console.error('signed copy stamp', row.id, error)
  return { sent: true, to, at }
}
