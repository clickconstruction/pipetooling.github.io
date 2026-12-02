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
import { formatDenverCalendarDayWithYear, formatDenverTimeOnly } from '../../utils/dateUtils'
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

/** Under **Form answers**, when the layout did not come back: the answers cannot be named, and the PDF still holds them. */
export const SIGNED_RECORD_LAYOUT_DID_NOT_READ = 'The form’s layout did not read, so its answers are not listed here. The PDF holds them.'

/** Under **Signature**, when the image did not open. It says who it opens for, so a reader knows whether to try again. */
export const SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN = 'The signature’s image did not open. It opens for the office, and for an estimator on an outside company’s paper.'

/** The foot of **Form answers**: where the sensitive answers are, and who opens the signed PDF. */
export const SIGNED_RECORD_PDF_RULE =
  'Sensitive answers are never stored on the row. A signed PDF that holds a hidden number opens for devs, controllers and pay-approved masters. Any other signed PDF opens for the office. Each open is logged. An estimator opens an outside company’s. A training estimator opens none.'
