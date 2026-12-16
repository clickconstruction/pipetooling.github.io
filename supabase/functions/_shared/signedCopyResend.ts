/**
 * A signed copy emailed later, by the office (punch list #458, call 15). The signature emails the signer their copy
 * once, to the address the paper kept. A walk-up who gave a mobile and no email got none, and nobody could send one
 * on. **Email the signed copy…** on a signed paper's record is that press: the office types or keeps an address and
 * `person-paper-pdf` emails the same PDF there.
 *
 * These are the rules of that send, pure and dependency-free: the app's window reads them too, so the press and the
 * function refuse in the same words.
 */

/** A signed paper as far as the later send reads it. */
export interface CopyResendRow {
  status?: string | null
  doc_type?: string | null
}

/** Why a copy does not go, each in the words the office reads. */
export const COPY_RESEND_REFUSALS = {
  role: 'Only the office emails a signed copy.',
  training: 'A training account cannot email a signed copy.',
  notSigned: 'This paper is not signed yet, so it has no signed copy to email.',
  kind: 'Only an agreement’s signed copy is emailed from here.',
  address: 'Type the email address the copy goes to.',
  noPdf: 'This paper has no PDF to email.',
  officeStep: 'This form waits for the office’s half. Finish it, then email the copy.',
  failed: 'The copy could not be emailed right now. Try again.',
} as const

const OFFICE_ROLES = ['dev', 'master_technician', 'assistant', 'controller']

/** Who may email a signed copy: the four roles that send a paper, and never a training account or a digital twin. */
export function copyResendCallerRefusal(caller: { role?: string | null; read_only?: boolean | null; is_digital_twin?: boolean | null } | null | undefined): string | null {
  if (!OFFICE_ROLES.includes(caller?.role ?? '')) return COPY_RESEND_REFUSALS.role
  if (caller?.read_only || caller?.is_digital_twin) return COPY_RESEND_REFUSALS.training
  return null
}

/** The address as it is sent to, or null when what was typed is not one. */
export function copyResendAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return email
}

/**
 * Why this paper's copy does not go, or null when it may. Only a signed agreement: an hours statement, a W-9, a
 * certificate or a licence holds a tax number or is HR's own, as the signature's own copy rules it.
 */
export function copyResendPaperRefusal(row: CopyResendRow | null | undefined): string | null {
  if (row?.status !== 'signed') return COPY_RESEND_REFUSALS.notSigned
  if ((row.doc_type ?? 'agreement') !== 'agreement') return COPY_RESEND_REFUSALS.kind
  return null
}

/** What became of the send, as the function answers a send that did not go. */
export type CopyResendMiss = 'no_pdf' | 'office_step' | 'no_mail_key' | 'failed'

/**
 * The words for a send that did not go. A mail the service refused says the service's own reason, since *try again*
 * is wrong for an address it will never take (the service refuses `example.com`, finding 745). Only the office reads
 * it. A missing mail key is ours to mend and says the plain words.
 */
export function copyResendMissWords(reason: CopyResendMiss, detail?: string | null): string {
  if (reason === 'no_pdf') return COPY_RESEND_REFUSALS.noPdf
  if (reason === 'office_step') return COPY_RESEND_REFUSALS.officeStep
  const said = (detail ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  if (reason === 'failed' && said) return `The copy was not emailed. The mail service said: ${said}`
  return COPY_RESEND_REFUSALS.failed
}
