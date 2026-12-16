/**
 * The Signed contract window's words about what a reader is answered (punch list #403, the owner's second decision of
 * 2026-11-22). The window makes three reads past the paper's own row: the form's layout, which names each answer, the
 * signature's image, and the signed file. The office's four roles are answered the first two. So is an estimator on
 * an outside company's paper, since `20261123184149_estimator_reach.sql`. So a layout or an image that does not come
 * back is a failure the window says in words, where before it was a rule for an estimator.
 *
 * The signed file has its own gate (`open-contract-form-pdf`, `_shared/contractFormPdfGate.ts`), and the window says
 * who it opens for.
 */
import { formatDenverCalendarDayWithYear, formatDenverTimeOnly, formatWorkDateYmdFriendly } from '../../utils/dateUtils'
import { paperSiteNote, type DevelopmentNames } from '../addresses/paperSite'
import { val } from '../valuesInPlace'

/**
 * The record's own line for the site its paper names (punch list #439, finding 517): `For the site at 118 Old Quarry
 * Trl, Sampleton, TX.`, with `, printed on the paper` when the signer read the address, or `For the site Old Quarry
 * Ranch.` for a paper that names a development. A signed paper of words says nothing of its site unless the office
 * ticked the print, so the record is where the office reads which site a signature was for. '' when it names none.
 */
export function signedRecordSiteLine(row: { site_address?: string | null; site_prints_address?: boolean | null; site_development_id?: string | null }, developments?: DevelopmentNames): string {
  const note = paperSiteNote(row, developments)
  return note ? `${note.charAt(0).toUpperCase()}${note.slice(1)}.` : ''
}

/** The record's line for a paper signed on our own device, handed over. */
export const SIGNED_IN_PERSON_WORDS = 'Signed in person, on our own device.'

/** The table and the kind of record a paper's consent row is kept under (`esign_consents`). */
export const PAPER_CONSENT_RECORD_TYPE = 'person_contract_document'

/**
 * The record's line for how a paper was signed, from its consent row's method (finding 725, punch list #458). A
 * paper handed over on our own device is kept as `in_person` there and nowhere on the paper's own row, so no screen
 * said it: the record now does. A paper signed on the signer's own device, typed or drawn, gets no line, and so does
 * one with no consent row or a row the reader could not be answered.
 */
export function signedInPersonLine(method: string | null | undefined): string {
  return method === 'in_person' ? SIGNED_IN_PERSON_WORDS : ''
}

/**
 * The record's line for a paper someone said they saw signed (finding 748, punch list #458):
 * `Dana Ruiz saw it signed, Nov 30, 2026 at 2:18 PM.`, the name, the day and the time marked. Whoever shows a signing
 * code presses **I saw them sign** and the paper keeps who and when (`witnessed_by`, `witnessed_at`). The code's
 * window showed it as *Signed, seen* and shut, and no screen said it afterwards: the record now does. A name that
 * does not read, or a person no longer on the list, leaves `Seen signed, Nov 30, 2026 at 2:18 PM.` '' for a paper
 * nobody marked. The day carries its year, since a record is read long after.
 */
export function signedRecordWitnessLine(input: { witnessedAt?: string | null; witnessName?: string | null }): string {
  const ms = input.witnessedAt ? Date.parse(input.witnessedAt) : NaN
  if (Number.isNaN(ms)) return ''
  const when = `${val('day', formatDenverCalendarDayWithYear(ms))} at ${val('time', formatDenverTimeOnly(ms))}`
  const name = (input.witnessName ?? '').replace(/\s+/g, ' ').trim()
  return name ? `${val('name', name)} saw it signed, ${when}.` : `Seen signed, ${when}.`
}

/**
 * When the signer agreed, for the record's **Signed:** (finding 788, punch list #482): `Nov 30, 2026 at 2:16 PM`, the
 * day in the app's own words and the time to the minute, on the company's clock. The record drew it through the
 * device's own format, a date with slashes and the seconds. The day carries its year, since a record is read long
 * after. '' for a time that does not read, and the record then draws no **Signed:**.
 */
export function signedRecordSignedWhen(consentedAt: string | null | undefined): string {
  const ms = consentedAt ? Date.parse(consentedAt) : NaN
  if (Number.isNaN(ms)) return ''
  return `${formatDenverCalendarDayWithYear(ms)} at ${formatDenverTimeOnly(ms)}`
}

/**
 * The day a paper was recorded as signed, for the record's **Recorded:** (finding 788): `Nov 30, 2026`. The paper
 * keeps a calendar day there and no time (`person_contract_documents.signed_at` is a date). Read as a moment it is
 * midnight in London, which the record drew as the evening of the day before with a time nobody recorded. A plain
 * day is written from its own parts and says no time. A full moment, should one ever be kept, gives its day on the
 * company's clock. '' for a day that does not read.
 */
export function signedRecordRecordedDay(signedAt: string | null | undefined): string {
  const raw = (signedAt ?? '').trim()
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (day) {
    const month = Number(day[2])
    const date = Number(day[3])
    // Day 0 of the next month is this month's last day.
    if (month < 1 || month > 12 || date < 1 || date > new Date(Number(day[1]), month, 0).getDate()) return ''
    return formatWorkDateYmdFriendly(raw)
  }
  const ms = raw ? Date.parse(raw) : NaN
  return Number.isNaN(ms) ? '' : formatDenverCalendarDayWithYear(ms)
}

/** The record's label for the name a person typed on a signing code's page. */
export const SIGNED_RECORD_TYPED_ON_CODE_LABEL = 'Typed on the signing code’s page:'

/**
 * The name a person typed on a signing code's page, for the record's **Typed on the signing code's page:** (finding
 * 792, punch list #482). A paper off a signing code keeps two names: the one typed on the code's page
 * (`signer_name`), which the Leader was told at the table, and the one typed as the signature
 * (`signer_printed_name`). The record drew the signature's alone, so a person who typed in as *Lena Park* and signed
 * as *Lena M. Park* was on the record by a name the Leader never heard. The code's window shows both (`codeLines`,
 * finding 743), and the record now does, read the same way: spaces closed up, and case not counted. '' when the paper
 * did not come off a code, when it keeps either name alone, or when the two are the same. On any other paper
 * `signer_name` is the signer the office named, which is not a name the signer typed, so it is never drawn here.
 */
export function signedRecordTypedOnCodeName(row: { signing_code_id?: string | null; signer_name?: string | null; signer_printed_name?: string | null }): string {
  if (!(row.signing_code_id ?? '').trim()) return ''
  const word = (v: string | null | undefined): string => (v ?? '').replace(/\s+/g, ' ').trim()
  const typed = word(row.signer_name)
  const signedAs = word(row.signer_printed_name)
  return typed && signedAs && typed.toLowerCase() !== signedAs.toLowerCase() ? typed : ''
}

/**
 * Whether a paper is a form's, read from the paper's own row (finding 982). The form's id alone said so before, and
 * deleting a form clears that id on every paper made from it, so a signed paper then read *No document content was
 * stored* with its signed PDF and its answers still on the row.
 */
export function paperIsOfAForm(row: { form_template_id?: string | null; form_pdf_storage_path?: string | null; form_scan_storage_path?: string | null; form_values?: unknown } | null | undefined): boolean {
  if (!row) return false
  if (row.form_template_id || row.form_pdf_storage_path || row.form_scan_storage_path) return true
  const values = row.form_values
  return values != null && typeof values === 'object' && Object.keys(values).length > 0
}

/**
 * Under **Form answers**, on a paper whose form has since been deleted. The layout said which answers print in the PDF
 * alone, so without it none is listed.
 */
export const SIGNED_RECORD_FORM_DELETED = 'The form this paper was made from has since been deleted, so its answers are not listed here. The PDF holds them.'

/** Under **Form answers**, when the layout did not come back: the answers cannot be named, and the PDF still holds them. */
export const SIGNED_RECORD_LAYOUT_DID_NOT_READ = 'The form’s layout did not read, so its answers are not listed here. The PDF holds them.'

/** Under **Signature**, when the image did not open. It says who it opens for, so a reader knows whether to try again. */
export const SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN = 'The signature’s image did not open. It opens for the office, and for an estimator on an outside company’s paper.'

/** The foot of **Form answers**: where the sensitive answers are, and who opens the signed PDF. */
export const SIGNED_RECORD_PDF_RULE =
  'Sensitive answers are never stored on the row. A signed PDF that holds a hidden number opens for devs, controllers and pay-approved masters. Any other signed PDF opens for the office. Each open is logged. An estimator opens an outside company’s. A training estimator opens none.'
