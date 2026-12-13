import type { LienMailPieceRow } from '../mail/lienMailPieces'
import type { RetainageUnrecordedRow } from '../ar/retainageSuggested'
import type { LienDeskItemRow, LienDeskNeedsYou, LienDeskQueue, LienNoticeMonthRow, LienNoticePolicy } from './lienDesk'
import type { PromisedPayDate } from './billedExpectedPay'
import type { LienAffidavitQueue, LienAffidavitRow } from './lienDeskAffidavits'
import type { LienRetainageQueue, LienRetainageRow } from './lienDeskRetainage'
import type { LienFiledDayRow } from './lienFiledDays'
import type { LetterTwoStatus } from './lienLetterTwo'
import type { OwnerCall } from './lienOwnerCall'
import type { CustomerAddressRow, JobPropertyOwnerLike } from './lienProperty'
import type { LienClaimCorrection } from './lienClaimCorrection'
import type { LienAffidavitMonthsByHand } from './lienAffidavitMonthsByHand'
import type { LienWaiversOnRecordRead } from './lienWaiversOnRecord'
import type { JobLienFilingRow } from './lienDeadlines'
import type { JobDemandLetterRow } from './demandLetterTracking'
import type { LienOffPathJob } from './lienOffPathBin'
import type { LienPublicJob } from './lienPublicProperty'

/**
 * A job and a GC as the Lien desk reads them, and everything the desk reads in one piece.
 * Their home is here, under `src/lib`, so the lowest layer can name them without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useLienDeskData.ts` exports them again.
 */

/** The slice of jobs_ledger the desk shows and prints from. */
export type LienDeskJob = {
  id: string
  hcp_number: string
  click_number: string | null
  job_name: string | null
  job_address: string | null
  customer_id: string | null
  customer_name: string | null
  gc_customer_id: string | null
  customer_address_id: string | null
  revenue: number | null
  payments_made: number | null
  /** The job's status (v2.6380) — `lienBilledOpen` reads a job billed as one shell by it. */
  status?: string | null
  master_user_id: string | null
  /** 'YYYY-MM-DD' — the timeline's last-work fallback when the RPC's months are older (v2.3761). */
  last_work_date: string | null
  /** 'YYYY-MM-DD' — the first approved clock day (v2.6061, migration 20261029190000); absent until the migration is on prod, when the jobs read falls back to the list without it. */
  first_work_date?: string | null
  /** The day the job was created — the last-day line's fallback when there are no clock hours (v2.4676). */
  created_at?: string | null
  /** The job's bills with their two days (v2.7224): the last-day line names the latest sent, unpaid one before the creation day. */
  invoices?: Array<{ status: string | null; billed_at: string | null; sent_to_customer_at: string | null }> | null
  /** The lien clock (v2.3753): the day our contract on the job ended and how; null while open. */
  lien_contract_ended_on?: string | null
  lien_contract_ended_how?: string | null
  /** The last day of work set by hand (v2.4676), with who, when and why; null while the clock hours (or the creation day) stand. */
  lien_last_work_on?: string | null
  lien_last_work_note?: string | null
  lien_last_work_set_at?: string | null
  lien_last_work_set_by?: string | null
  /** The stand-in month a person confirmed (v2.7280, `lienMonthCheck.ts`), with who, when and the note; absent until the migration is on prod, when the jobs read falls back to the list without them. */
  lien_month_checked_month?: string | null
  lien_month_checked_at?: string | null
  lien_month_checked_by?: string | null
  lien_month_checked_by_name?: string | null
  lien_month_check_note?: string | null
  /** Unpaid subcontract retainage the GC holds (v2.3753); null = not recorded. */
  lien_retainage_held?: number | null
  lien_payment_bond?: string | null
  /** When the job went on the attorney's list (the Collections flag); the bin *Public jobs · bond claim* reads it. */
  collections_at?: string | null
  /** The job's trade (v2.3849) — the letters' "plumbing contractor" / "electrical contractor" and the form's default type of labor. */
  service_type?: { name: string } | null
  /** The open in-kind deal that pays the job (punch list #301); set, the job is off the desk (v2.7253, `lienInKind.ts`). */
  in_kind_arrangement_id?: string | null
  /** The job's own answer (v2.7504, `lienJobPath.ts`): `'off_path'`, a person took it off the lien path and it is off the desk; with who, when and why. */
  lien_path_answer?: string | null
  lien_path_answered_at?: string | null
  lien_path_answered_by?: string | null
  lien_path_reason?: string | null
}

export type LienDeskGc = {
  id: string
  name: string
  address: string
  email: string
  policy: LienNoticePolicy
  policyNote: string
}

export type LienDeskData = {
  queue: LienDeskQueue
  summary: LienDeskNeedsYou
  rows: LienNoticeMonthRow[]
  items: LienDeskItemRow[]
  /** The affidavit kind (v2.3412): the § 53.052 window per job. */
  affidavits: LienAffidavitQueue
  affidavitRows: LienAffidavitRow[]
  /** Each filed lien's last day to file, at any age (v2.9393): the suit day hangs on it where the rows above have none. The Lien desk's own read alone carries it. */
  filedDays?: LienFiledDayRow[]
  /** The retainage kind (v2.3753): the § 53.057 window per job with recorded retainage. */
  retainage: LienRetainageQueue
  retainageRows: LienRetainageRow[]
  /** The open jobs under a GC whose bills or notes say retainage is held with none recorded (`retainageSuggested.ts`): the list above the retainage piles, To do's rows and the Board's count. Absent in light mode. */
  retainageUnrecorded?: RetainageUnrecordedRow[]
  /** Why that read failed, in words; null or absent when it did not. The rest of the desk stands without it. */
  retainageUnrecordedFailure?: string | null
  /** Letter two (v2.3760): where the second owner letter stands on every job with a sent notice. */
  letterTwoByJob: Record<string, LetterTwoStatus>
  /** The owner's call per job (v2.3767), from the notice items — the affidavit piles and the grid read it. */
  ownerCallByJob: Record<string, OwnerCall>
  jobsById: Record<string, LienDeskJob>
  gcsById: Record<string, LienDeskGc>
  addressesById: Record<string, CustomerAddressRow>
  /**
   * The jobs off the lien path (`lienPublicProperty.ts`): every job whose property record says *public*. They are
   * taken out of every list above where the lists are built, so no reader holds a rule of its own, and handed on here
   * for the bin *Public jobs · bond claim*. Empty when none, and before the answer's migration is pushed. The three
   * fields are the read's own: a hand-built set of desk data (the GC run's, a test's) may leave them out.
   */
  publicJobs?: LienPublicJob[]
  /**
   * The jobs a person took off the lien path for a reason of their own (`lienJobPath.ts`, v2.7521): out of every list
   * above, as the public ones are, and handed on here for the bin *Off the lien path*, each with why, who and the day.
   * Every such job that still owes money is here, whether or not a reader or a paper named it. Empty in light mode.
   */
  offPathJobs?: LienOffPathJob[]
  /** The jobs still on the lien path whose property reads as public and has no answer yet: the Board's amber line. */
  publicAskJobIds?: ReadonlySet<string>
  /** The property record under each job on the desk, and under each job off the path, by `customer_addresses.id`: the public property question reads it. */
  propertiesById?: Record<string, CustomerAddressRow>
  ownerByJob: Record<string, JobPropertyOwnerLike>
  promisesByJob: Record<string, PromisedPayDate>
  /** GCs that already received at least one live § 53.056 notice from us (any job). */
  gcsWithPriorNotice: ReadonlySet<string>
  /** GCs with a held desk item, live or past (the leader held them before). */
  gcsHeldBefore: ReadonlySet<string>
  /** The claim set by hand per job (v2.3682) — empty when none, or when the table is not there yet. */
  claimCorrectionsByJob: Record<string, LienClaimCorrection>
  /** The months set by hand per job (v2.7270, `job_lien_affidavit_months`): the paper names these in place of the record's. Empty in light mode, and when the read failed. */
  affidavitMonthsByJob: Record<string, LienAffidavitMonthsByHand>
  /** The waivers and releases kept on each job, past a draft and not voided, with the place of each bill one names (v2.9737, `lienWaiversOnRecord.ts`). Absent in a fixture that predates it, and read as none. */
  waiversOnRecord?: LienWaiversOnRecordRead
  /** The payments on every job with a sent notice, with their day (PR 2 of #274): the step brief's timeline draws each as a row. Absent in light mode or when the read failed. */
  paymentsByJob?: Record<string, Array<{ amount: number; paidOn: string | null }>>
  /** The job's affidavits and releases of record (v2.3761) — the timeline's tail; empty in light mode. */
  filingsByJob: Record<string, JobLienFilingRow[]>
  /** The job's live demand letters (v2.3880) — the timeline's demand node on the desk's panes; absent in light mode and on the GC run. */
  demandLettersByJob?: Record<string, JobDemandLetterRow[]>
  /** The mail pieces behind the filings (the Docsmit train, 6b), by filing id; absent in light mode, and empty until a notice mails through Docsmit. */
  mailPiecesByFiling?: Record<string, LienMailPieceRow[]>
  /** The filed liens whose copies were printed here, by filing id (`lienServeStage.ts`): a door to those copies reads *Enter mail numbers*, not *Print the copies to mail*. Absent in light mode. */
  servePrintedFilingIds?: string[]
  /** The pieces behind each approved desk item (v2.5532), from prepare on: the run builds a copy that already went through Docsmit as mailed. Absent in light mode. */
  mailPiecesByItem?: Record<string, LienMailPieceRow[]>
  /** The newest inbound Messages line after each job's last courtesy, ISO (punch list #249, row 3), for the jobs one came back on — `courtesyByJobFrom` closes on it. Read in light mode too, so the Dashboard's lien month and the desk agree; absent when the read failed. */
  courtesyRepliedAtByJob?: Record<string, string>
}
