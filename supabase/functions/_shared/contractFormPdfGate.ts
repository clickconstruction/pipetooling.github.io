/**
 * Who may open a signed form's PDF or its paper scan (`open-contract-form-pdf`). That file is the one place a form's
 * whole answers live, a tax number among them, so the function says who its caller may be itself and writes with the
 * service role only after. Pure: the handler reads the facts and asks here.
 *
 * - A dev and the controller open every signed form.
 * - A leader opens every signed form but a signed hours statement, once they are pay-approved.
 * - An estimator opens a signed form whose paper is with an outside company, a signed W-9 among them (punch list #403,
 *   the owner's calls 10 and 11 of 2026-11-20). The database says which papers those are: `estimator_reads_paper`,
 *   the same rule the estimator's read policy follows. A digital twin reads as an estimator and opens none.
 * - An estimator in training opens none either (punch list #403, the owner's second decision of 2026-11-22): a
 *   training account reads the line and is refused the signed file. The other openers are as they were.
 * - The office opens a signed form that asks for no hidden number (punch list #439, the person's yes of 2026-11-29:
 *   "May the office open a signed form's file, when it asks for no hidden number?"). The office here is an assistant,
 *   and a leader who is not pay-approved. A form asks for a hidden number when its layout has a box marked sensitive,
 *   or when the signed row keeps a hint of one: a W-9, a direct deposit form, an I-9. Those stay as they were. A
 *   vendor's NDA made into a form asks for none, so the office that sent it can open what came back. A training
 *   account is refused on this road, as an estimator in training is: it reads the line and not the file.
 * - Everyone else is refused.
 * - A signed hours statement is payroll data and opens for a dev and the controller alone (the call of 2026-11-02).
 */

/** The caller's account row, as far as the gate reads it. */
export interface FormPdfCaller {
  role?: string | null
  is_digital_twin?: boolean | null
  /** Training mode (`users.read_only`). */
  read_only?: boolean | null
}

/** A refusal, in the words the caller reads. */
export interface FormPdfRefusal {
  status: number
  error: string
  code: 'forbidden'
}

/**
 * What the caller is to the gate, from their account row alone: `always` opens every signed form, `master` needs the
 * pay-approved list, `estimator` needs the paper to be an outside company's, and `none` is refused whatever the paper.
 */
export type FormPdfOpener = 'always' | 'master' | 'office' | 'estimator' | 'none'

export const FORM_PDF_REFUSALS = {
  role: 'Only the office opens a signed form.',
  /** For the office, on a form that asks for a hidden number. */
  hidden: 'This form holds a hidden number. It opens for a dev, the controller or a pay-approved master.',
  twin: 'A digital twin cannot open a signed form.',
  hoursStatement: 'A signed hours statement opens for a dev or the controller alone.',
  estimator: 'An estimator opens a signed form of an outside company, and no other.',
  training: 'A training account does not open a signed form.',
} as const

const refuse = (error: string): FormPdfRefusal => ({ status: 403, error, code: 'forbidden' })

/** What the caller is to the gate. A twin is `none` whatever its role says, and so is an estimator in training. */
export function formPdfOpener(caller: FormPdfCaller | null | undefined): FormPdfOpener {
  const role = caller?.role ?? ''
  if (role === 'dev' || role === 'controller') return 'always'
  if (role === 'master_technician') return 'master'
  if (role === 'assistant' && !caller?.is_digital_twin) return 'office'
  if (role === 'estimator' && !caller?.is_digital_twin && !caller?.read_only) return 'estimator'
  return 'none'
}

/** The facts the handler reads before it opens a file. Each is asked only for the opener it matters to. */
export interface FormPdfFacts {
  /** A leader is on the pay-approved list. */
  payApprovedMaster?: boolean
  /** The paper is a signed hours statement's copy. */
  hoursStatement?: boolean
  /** The database's answer for an estimator: the paper is with an outside company (`estimator_reads_paper`). */
  estimatorReads?: boolean
  /** The form asks for no hidden number (`formAsksNoHiddenNumber`). Only a plain yes opens for the office. */
  noHiddenNumber?: boolean
}

/**
 * True when a signed form asks for no hidden number: its layout is on file with no box marked sensitive, and the
 * signed row keeps no hint of a hidden answer. The hints are the row's own record of what was typed, so a layout
 * changed after the signing cannot open an older file that holds a number. A layout that did not read is no yes.
 */
export function formAsksNoHiddenNumber(schema: unknown, hints: unknown): boolean {
  const boxes = (schema as { boxes?: unknown } | null | undefined)?.boxes
  if (!Array.isArray(boxes)) return false
  if (!boxes.every((b) => b != null && typeof b === 'object' && (b as { sensitive?: unknown }).sensitive !== true)) return false
  if (hints == null) return true
  return typeof hints === 'object' && !Array.isArray(hints) && Object.keys(hints as Record<string, unknown>).length === 0
}

/**
 * The office's own rule: never a training account, never a signed hours statement, and a form only when it asks for
 * no hidden number. The training rule is the owner's of 2026-11-22 for an estimator, kept for the road this opens.
 */
function officeRefusal(caller: FormPdfCaller | null | undefined, facts: FormPdfFacts): FormPdfRefusal | null {
  if (caller?.read_only) return refuse(FORM_PDF_REFUSALS.training)
  if (facts.hoursStatement) return refuse(FORM_PDF_REFUSALS.hoursStatement)
  return facts.noHiddenNumber === true ? null : refuse(FORM_PDF_REFUSALS.hidden)
}

/**
 * The refusal, or null when the file may open. An estimator's refusal says the same thing whether the paper is a
 * person's or is not there, so it tells them nothing about a paper they cannot read.
 */
export function formPdfRefusal(caller: FormPdfCaller | null | undefined, facts: FormPdfFacts): FormPdfRefusal | null {
  const opener = formPdfOpener(caller)
  if (opener === 'always') return null
  if (opener === 'none') {
    if (caller?.role !== 'estimator') return refuse(FORM_PDF_REFUSALS.role)
    // An estimator the gate turned away before it asked about the paper: a twin first, then a training account.
    return refuse(caller.is_digital_twin ? FORM_PDF_REFUSALS.twin : caller.read_only ? FORM_PDF_REFUSALS.training : FORM_PDF_REFUSALS.role)
  }
  if (opener === 'master') {
    // A leader who is not pay-approved opens what the office opens.
    if (!facts.payApprovedMaster) return officeRefusal(caller, facts)
    return facts.hoursStatement ? refuse(FORM_PDF_REFUSALS.hoursStatement) : null
  }
  if (opener === 'office') return officeRefusal(caller, facts)
  // An estimator: only a paper the database says is an outside company's, and never a signed hours statement. The
  // paper's own refusal comes first, so a paper they cannot read is never named as a statement.
  if (facts.estimatorReads !== true) return refuse(FORM_PDF_REFUSALS.estimator)
  return facts.hoursStatement ? refuse(FORM_PDF_REFUSALS.hoursStatement) : null
}
