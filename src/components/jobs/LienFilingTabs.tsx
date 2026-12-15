import { LienPaperReview } from './LienPaperReview'
import { requireReviewed } from '../../lib/jobs/lienPaperReviewIo'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ownerReviewHold, type OwnerReview } from '../../lib/jobs/lienOwnerReview'
import { readOwnerReview } from '../../lib/jobs/lienOwnerReviewIo'
import { landOnWhenThere } from '../../lib/landOn'
import { lienMailProofLandingFocus, lienMailProofSelectors, lienMailProofWindowSpot, type LienMailProofLanding } from '../../lib/jobs/lienMailProofDoor'
import { LIEN_SERVE_FORM_WORDS, lienServeFormHead } from '../../lib/jobs/lienServeStage'
import { cleanStoredAddress } from '../../lib/displayAddress'
import type { JobWithDetails } from '../../types/jobWithDetails'
import type { PhysicalInvoiceIssuer } from '../../lib/physicalInvoiceIssuer'
import { appendToFilingPrintHtml, prependToFilingPrintHtml, buildLienAffidavitBlocks, buildLienNoticeBlocks, buildReleaseOfRecordBlocks, filingDocFooter, filingDocHtml, filingDocPdfBlob, filingDocPrintHtml, filingLetterheadFromIssuer, lienAffidavitPrintOptions, filingPdfFilename, type FilingDocBlock, type FilingDocExtras, type FilingPrintOptions, type LienAffidavitFields, type LienNoticeFields, type ReleaseOfRecordFields } from '../../lib/jobsDocuments/lienFilingDocuments'
import { demandDate, demandMoney } from '../../lib/jobsDocuments/demandLetter'
import { serveDueForFiling, liveFilings, type JobLienClock, type JobLienFilingRow } from '../../lib/jobs/lienDeadlines'
import { documentLinkWords, filingDocumentPayload, normalizeDocumentUrl, type LienFilingDocument } from '../../lib/jobs/lienFilingDocumentLink'
import { FilingSheetNote } from './FilingSheetNote'
import LienNoticeByHandPane from './LienNoticeByHandPane'
import { isLienAppliedRow, lienAppliedRowWords, type LienAppliedRow } from '../../lib/jobs/lienNoticeApply'
import { undoLienNoticeApply } from '../../lib/jobs/lienNoticeApplyIo'
import { lienVoidPaperStuck, lienVoidPaperWords } from '../../lib/jobs/lienFilingVoid'
import { voidLienFiling } from '../../lib/jobs/lienFilingVoidIo'
import LienRecordSheet from './LienRecordSheet'
import { LienFiledScanPress } from './LienFiledScanPress'
import { LIEN_CLERK_SCAN_NOTE, LIEN_RELEASE_SCAN_NOTE, LIEN_RELEASE_SCAN_WORDS } from '../../lib/jobs/lienScanFile'
import { LIEN_SCANS_DOOR_FROM_FILING } from '../../lib/jobs/lienScanBatch'
import { lienDeskHref } from '../../lib/lien/lienDeskRoute'
import { recordSheetField, recordSheetLabel } from './lienRecordSheetStyles'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useBankChecks } from '../../hooks/useBankChecks'
import {
  customerAddressLienGaps,
  lienPropertyOwnerDisplayName,
  resolveLienProperty,
  type CustomerAddressRow,
  type JobPropertyOwnerLike,
} from '../../lib/jobs/lienProperty'
import { openHtmlPreviewWindow, openHtmlPrintWindow } from '../../lib/jobsDocuments/printWindow'
import { fileSentCopy, printAndFile } from '../../lib/sent/sentCopiesIo'
import { lienAffidavitPrintPaper, lienNoticePrintFields, lienPrintSourceSnapshot } from '../../lib/jobs/lienPrintSworn'
import { LIEN_AFFIDAVIT_TAB_HELD_SELECTOR, LIEN_AFFIDAVIT_TAB_SPOT_SELECTOR, LIEN_RELEASE_TAB_SPOT_SELECTOR, lienReleaseTabSpot } from '../../lib/jobs/lienWindowNextStep'
import { lienWindowPrintNote } from '../../lib/jobs/lienWindowPrintNote'
import type { LienTimelineNoticeState } from '../../lib/jobs/lienTimeline'
import { LIEN_HELP_STYLES, lienHelpCoverSheetHtml, lienHelpGuideCopyHtml, lienHelpNoticeMailBy, lienHelpNoticeSheetHtml, lienHelpPaperFromFields, lienHelpPrintHtml, type LienHelpNotice } from '../../lib/jobs/lienHelpSheet'
import { LIEN_HELP_SHEET_BOX, LIEN_NOTICE_RECORD_BOX, useLienHelpSheetChoice, useLienNoticeRecordChoice } from './lienHelpSheetChoice'
import { lienNoticeRecord } from '../../lib/jobs/lienNoticeRecord'
import { LIEN_RECORD_STYLES, lienNoticeCopiesHtml, lienNoticeCopyNotices, lienNoticeRecordSheetHtml } from '../../lib/jobs/lienNoticeRecordSheet'
import { LienSigningCountyBox } from './LienSigningCountyBox'
import { useLienSigningCounty } from './lienSigningCountyChoice'
import { useLienAskPeople } from './lienAskPeopleChoice'
import { lienClerkFor } from '../../lib/jobs/lienCountyClerks'
import { lienHelpGuideCode, lienHelpNoticeRecordCode, lienHelpRecordCode } from '../../lib/jobs/lienHelpGuideCode'
import { buildDemandLetterPacket, mergePdfBlobs } from '../../lib/jobsDocuments/demandLetterPacket'
import { buildPhysicalInvoicePdfBlob } from '../../lib/physicalInvoicePdf'
import { payPageBlocks, payPageRows, type PayPageAssets } from '../../lib/jobs/lienNoticePayPage'
import { buildPayPageAssets } from '../../lib/jobs/lienNoticePayPageAssets'
import { noticeEnclosureRefItem, noticeInvoiceExhibitInputs, noticeInvoicePrintSections, type NoticeInvoiceDoc } from '../../lib/jobs/noticeInvoiceEnclosure'
import { runPayPageBlocks, type RunNotice, type RunPayPages, type RunRecipient } from '../../lib/jobs/lienDeskRun'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { LIEN_ONE_OFF_INK_WORDS, lienNoticeOneOffPlan, lienOneOffFiledHtml, lienOneOffPrintHtml } from '../../lib/jobs/lienNoticeOneOff'
import { supabase } from '../../lib/supabase'
import LienTrackingOwedEditor from './LienTrackingOwedEditor'
import { conflictingTracking, sendsTrackingOwed, TRACKING_CONFLICT } from '../../lib/jobs/lienSendTracking'
import { EMPTY_SERVICE_COPY, LIEN_CLERK_PAGE_NOTE, LIEN_SERVICE_PROOF_WORDS, heldServiceWords, noticeSendsWithReceipts, serviceCopyDraft, serviceProofLines, serviceSavedWords, serviceSends, type ServiceCopyDraft } from '../../lib/jobs/lienServiceProof'
import { LienReceiptPhotoPress } from './LienReceiptPhotoPress'
import { keepLienCopyProof } from '../../lib/jobs/lienReceiptKeepIo'
import LienFilingMailProof from './LienFilingMailProof'
import { readJobMailedCopies, type JobMailedCopies } from '../../lib/jobs/lienMailProofIo'
import { lienFilingHasMailProof } from '../../lib/jobs/lienMailProof'
import { lienServeHasContractor } from '../../lib/jobs/lienServeNumbers'
import { LienServeCopiesPress } from './LienServeCopiesPress'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useAuth } from '../../hooks/useAuth'
import { LienVoidedByHandRecords } from './LienVoidedByHandRecords'
import { LienVoidedRecords } from './LienVoidedRecords'
import { calendarYmdInAppTzFromIso, formatDenverTimeOnly, todayYmdInAppTz } from '../../utils/dateUtils'
import { homesteadStatementApplies } from '../../lib/jobs/lienNoticeDraft'
import { contractorAddressGate, lienOwnerIsPublic } from '../../lib/jobs/lienDeskAffidavits'
import { PUBLIC_OWNER_DESK_SENTENCE } from '../../lib/jobs/lienDesk'
import { HOMESTEAD_QUESTION_GATE_LABEL, homesteadQuestionOpen } from '../../lib/customers/homesteadAnswer'
import type { LienWorkSpanJob } from '../../lib/jobs/lienWorkSpan'
import { buildLienWindowAffidavitFields, lienWindowClaim, lienWindowClaimNotes, lienWindowSwornMonths, lienWindowWorkMonths } from '../../lib/jobs/lienWindowAffidavit'
import { lienStandInFlag, lienStandInSourceOf } from '../../lib/jobs/lienBillMonths'
import { lienWindowLastMonth } from '../../lib/jobs/lienTimelineDesk'
import { LIEN_NOTICE_CHECK_LEAD, lienAffidavitNoticeCheck, lienNoticeCheckLines } from '../../lib/jobs/lienAffidavitNoticeCheck'
import { LIEN_AFFIDAVIT_LONG_FORM_WORDS, type LienAffidavitForm } from '../../lib/jobs/lienAffidavitForm'
import { claimSplit, claimSplitWords, type LienClaimCorrection } from '../../lib/jobs/lienClaimCorrection'
import { lienAffidavitMonthsByHandWords, type LienAffidavitMonthsByHand } from '../../lib/jobs/lienAffidavitMonthsByHand'
import { lienMonthCheckedFor, lienMonthCheckedSheetRow, lienMonthCheckedWords, parseLienMonthCheck } from '../../lib/jobs/lienMonthCheck'
import { formatYmdMonthDay } from '../../lib/jobs/billedExpectedPay'
import type { JobWorkMonths } from '../../lib/jobs/forecastWorkMonths'
import { lienTradeWords } from '../../lib/jobs/lienTradeWords'
import { MoneyText } from '../Money'
import LienReleaseOverrideWindow from './LienReleaseOverrideWindow'
import { readReleaseOverride, releaseOverrideKeptLines, releaseOverrideRead, type ReleaseOverrideRecord } from '../../lib/jobs/lienReleaseOverride'
import { humanRoleLabel } from '../../lib/roleLabels'
import { ChangeableValue, ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { plainSentence } from '../../lib/valuesInPlace'
import { RELEASE_OF_RECORD_WORDS, canOverrideRelease, canReleaseAnyway, pickReleaseTarget, isOneLiveReleaseRefusal, releaseMoneyBackWords, releaseMoneyGate, releaseNeedsBank, releasePaperBlanks, releasePaperBlanksWords, releaseRecordDrift, releaseRecordFactsPatch, releaseReprintWords, RELEASE_RECORD_FACT_LABELS, type ReleaseRecordFact, releaseCorrectable, releasePaymentDatePatch, releasePaymentDateShown, releasePaymentDayAsk, releasePaymentDayBeforeLien, releasePaymentDayKey, releaseSavedHold, releaseSavedPaymentDay, releaseRecordedSentence, releaseSaveFields, releaseStampDayCheck, releaseStampPatch, releaseTargets, releasePaymentDayCheck } from '../../lib/jobs/lienReleaseOfRecord'
import { releaseLineWords } from '../../lib/jobs/lienReleaseLine'
import { VOID_REFUSAL_WORDS, affidavitVoidRefusal, affidavitVoidRefusalWindow, filingVoidPressSelector, recordedReleaseVoidWindow, releaseVoidTakesWords } from '../../lib/jobs/lienVoidRefusal'
import { fundsForPayment, payoffNote } from '../../lib/jobs/lienPayoffFields'
import { lastPayment } from '../../lib/jobs/lienPayoff'
import { releaseByNow, releaseFacts, releaseFactsPatch, releasePaperChangedSincePrint } from '../../lib/jobs/lienReleaseFacts'
import { countedLabel } from '../../lib/batchWords'
import { countyWords } from '../../lib/jobs/countyWords'

/**
 * The statutory filing tabs of the Lien instruments modal (v2.2645, phase 3):
 * the § 53.056 notice (statute's form verbatim, per-recipient send records),
 * the § 53.054 affidavit behind the readiness gate (owner / county+legal /
 * recorded notice / homestead hard-stop), and the release of a recorded lien
 * once a filing exists. Documents come from `lienFilingDocuments.ts`; records
 * land in `job_lien_filings`. The contract and paid amounts are the job's
 * (revenue, payments_made); the claim is the desk's: what the sent bills still
 * owe, less a claim set by hand (`lienWindowClaim`).
 */

const SEND_METHODS = ['certified_mail', 'traceable_courier', 'email', 'hand'] as const

const SEND_METHOD_LABELS: Record<string, string> = {
  certified_mail: 'certified mail, return receipt',
  traceable_courier: 'traceable courier',
  email: 'email',
  hand: 'hand delivery',
}

/** One copy's send while it is filled in. `receiptUrl` is the certified receipt's photo (v2.7557), '' until one is taken. */
type SendDraft = { method: string; tracking: string; sentOn: string; receiptUrl: string }
type SendSetter = (update: (d: SendDraft) => SendDraft) => void

/** One empty list for a caller that passes no bills: a fresh `[]` each render re-ran the pay-page effect, whose `setPayAssets({})` rendered again, without end. */
const NO_INVOICE_DOCS: NoticeInvoiceDoc[] = []

function todayYmd(): string {
  return todayYmdInAppTz()
}

export default function LienFilingTabs({
  job,
  jobNumber,
  activeTab,
  issuer,
  signerNameFallback,
  linkedAddress,
  jobOwnerRow,
  filings,
  clock,
  isSub,
  originalContractorName,
  originalContractorAddress = '',
  originalContractorAddressRead = false,
  ownerEmail,
  originalContractorEmail,
  onChanged,
  noticeMonths,
  invoiceDocs = NO_INVOICE_DOCS,
  workDays,
  workMonths,
  claimCorrection = null,
  claimCorrectionUnread = false,
  monthsByHand = null,
  affidavitForm = 'short',
  affidavitFormUnread = false,
  deskNoticeState = '',
  onOpenDeskNotice,
  land = null,
  landRelease = null,
  landAffidavit = null,
  releaseLienId = null,
  onGoToRelease,
  headSlotRef,
  onServePrinted,
  onClose,
}: {
  job: JobWithDetails
  jobNumber: string
  activeTab: 'notice' | 'affidavit' | 'release_record'
  issuer: PhysicalInvoiceIssuer | null
  signerNameFallback: string
  linkedAddress: CustomerAddressRow | null
  jobOwnerRow: JobPropertyOwnerLike
  filings: JobLienFilingRow[]
  clock: JobLienClock
  isSub: boolean
  /** The GC when we're the sub; our own company when original contractor. */
  originalContractorName: string
  /** The GC's address on file, for the affidavit's original contractor line (v2.6809); '' when we are the original contractor or none is on file. */
  originalContractorAddress?: string
  /** The GC's customer row was read (punch list #305): only then does the affidavit hold for a blank address. A row not read yet, or a failed read, holds nothing. */
  originalContractorAddressRead?: boolean
  /** Courtesy-email addresses when known ('' hides the email option for that recipient). */
  ownerEmail: string
  originalContractorEmail: string
  onChanged: () => void
  /** Months the notice names (the Lien desk, v2.3405); null = the last work month, as before. */
  noticeMonths?: string[] | null
  /** A stop window's card (`lienMailProofDoor.ts`): the copy to land on, scrolled to and lit for a moment. `at` tells one press from the next. */
  land?: (LienMailProofLanding & { at: number }) | null
  /** The head's release step was pressed (finding 804): land on the Release of record tab's own work, once for each press. `at` tells one press from the next. */
  landRelease?: { at: number } | null
  /** The head's affidavit step was pressed (finding 820): land on the paper's own presses, a second press included. */
  landAffidavit?: { at: number } | null
  /** The filed lien the opener's press was made on (finding 808): the Release of record tab opens on that lien, not on the job's first. Absent, the tab picks. */
  releaseLienId?: string | null
  /** The window that refuses an affidavit's void sends the person to that lien's release of record (finding 816): the window picks the paper and lands on the county's stamp. */
  onGoToRelease?: (affidavitId: string) => void
  /** The Lien window's slot at the top of each paper's pane (Way 2 of finding 803): on a computer the window draws its steps' band and the papers' bar there, inside the paper's own scroll. */
  headSlotRef?: (el: HTMLElement | null) => void
  /** The filed lien's copies went to the printer from this window's press. */
  onServePrinted?: (filingId: string) => void
  /** The unpaid bills as documents (v2.3437) — enclosed behind the § 53.056 notice (§ 53.056(a-3)). */
  invoiceDocs?: NoticeInvoiceDoc[]
  /** The job's work days for the period the affidavit's paragraph 5 swears (v2.6061): the Lien window's fresh last-day read, so a day set by hand reaches the paper the moment it is saved; absent, the job row's own. */
  workDays?: LienWorkSpanJob | null
  /** The forecast's months for the job (v2.6809): the first month's fallback for the period's start. A job with no sessions has none, and the period falls to its creation month, as the desk's draft does. */
  workMonths?: Pick<JobWorkMonths, 'months' | 'lastMonthKey'> | null
  /** The claim set by hand on the job (`job_lien_claim_corrections`), as the Lien desk reads it: an amount off what the sent bills owe, carried to the notice and the affidavit. */
  claimCorrection?: LienClaimCorrection | null
  /** The correction's read failed: the papers carry the bills' figure and the tab says to check the desk first. */
  claimCorrectionUnread?: boolean
  /** The months set by hand on the job (v2.7270, `job_lien_affidavit_months`): the paper names these in place of the record's, and the tab says so. */
  monthsByHand?: LienAffidavitMonthsByHand | null
  /** The form the job's affidavit was drafted on (punch list #305, `lienAffidavitForm.ts`): a paper approved on the earlier form prints on it. Absent, the short form. */
  affidavitForm?: LienAffidavitForm
  /** That read failed: the tab draws the earlier form and says to check the desk first. */
  affidavitFormUnread?: boolean
  /** Where this job's notice stands on the Lien desk, when the opener holds the desk's queue (v2.7516): an approved or printed one draws a note over the tab's presses. */
  deskNoticeState?: LienTimelineNoticeState
  /** Opens the desk on this job's notice; absent, the note has no press. */
  onOpenDeskNotice?: () => void
  /** Closes the Lien window: the × on a phone's record sheet (v2.4422). */
  onClose?: () => void
}) {
  // On a phone the record steps are sheets over the window's card (v2.4422); a computer keeps the boxes in the tab.
  const isMobile = useIsMobile()
  const { user: authUser, role: authRole, profileName } = useAuth()
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const [pdfBusy, setPdfBusy] = useState(false)
  const [encloseInvoice, setEncloseInvoice] = useState(true)
  const enclosedDocs = useMemo(() => (encloseInvoice ? invoiceDocs : []), [encloseInvoice, invoiceDocs])
  const [voidPendingId, setVoidPendingId] = useState<string | null>(null)
  // The refused void's way (finding 816, v2.9260): the release whose **Void** is lit for the affidavit that was pressed, then the affidavit once that release is voided.
  const [voidCoach, setVoidCoach] = useState<{ releaseId: string; affidavitId: string } | null>(null)
  const [voidWayBackId, setVoidWayBackId] = useState<string | null>(null)
  const [recordStep, setRecordStep] = useState<'notice_sends' | 'notice_by_hand' | 'affidavit_filing' | 'affidavit_service' | null>(null)
  const [ownerSend, setOwnerSend] = useState<SendDraft>({ method: 'certified_mail', tracking: '', sentOn: todayYmd(), receiptUrl: '' })
  const [ocSend, setOcSend] = useState<SendDraft>({ method: 'certified_mail', tracking: '', sentOn: todayYmd(), receiptUrl: '' })
  const [filingCounty, setFilingCounty] = useState('')
  // The saved copy (v2.3763): a link to the paper as sent or filed, typed with the record or added to a row later.
  const [docUrl, setDocUrl] = useState('')
  const [docNote, setDocNote] = useState('')
  const [docEditId, setDocEditId] = useState<string | null>(null)
  const [docEdit, setDocEdit] = useState<{ url: string; note: string }>({ url: '', note: '' })
  const [filingNumber, setFilingNumber] = useState('')
  const [filingDate, setFilingDate] = useState(todayYmd())
  const [serviceDate, setServiceDate] = useState(todayYmd())
  // The proof each mailed copy carries (punch list #314): a certified mail number and a photo of its receipt. Neither holds the day.
  const [ownerProof, setOwnerProof] = useState<ServiceCopyDraft>({ ...EMPTY_SERVICE_COPY })
  const [ocProof, setOcProof] = useState<ServiceCopyDraft>({ ...EMPTY_SERVICE_COPY })
  // The release of record (punch list #435, piece 2): its payment date starts on the last payment's day, not on today.
  // Since v2.9216 (finding 811's rest) it follows the job as it stands now until a person types a day: set once at the
  // open, it stayed on today when a payment was recorded with the window up, while the money line named the real day.
  const [releasePaymentTyped, setReleasePaymentTyped] = useState<string | null>(null)
  const releasePaymentDate = releasePaymentDateShown(releasePaymentTyped, job.payments ?? [], todayYmd())
  /** The lien and day a person kept a payment date for, though it is before the lien was filed: asked once, then taken. */
  const [releaseDayKept, setReleaseDayKept] = useState<string | null>(null)
  /** The filed lien the release tab is on, when the job holds more than one and one was picked. */
  const [releaseTargetId, setReleaseTargetId] = useState<string | null>(null)
  /** The reason a release goes out with money still open: null while the box is shut. */
  const [releaseAnyway, setReleaseAnyway] = useState<string | null>(null)
  /** The office's override (punch list #477): what the boxed prompt kept, and the lien it was kept for. It is written with the release at its save. */
  const [releaseOverride, setReleaseOverride] = useState<{ affidavitId: string; record: ReleaseOverrideRecord } | null>(null)
  const [releaseOverrideOpen, setReleaseOverrideOpen] = useState(false)
  /**
   * A go-ahead serves one release (finding 875). The boxed prompt's record and the typed reason were kept after the
   * save, so once that release was voided **Save release record** stood live on the first one's boxes, reason and
   * note, with no prompt. They are dropped the moment a release of this lien is saved or found saved.
   */
  const spendReleaseGoAhead = useCallback(() => {
    setReleaseOverride(null)
    setReleaseOverrideOpen(false)
    setReleaseAnyway(null)
  }, [])
  const [busy, setBusy] = useState(false)

  const property = useMemo(() => resolveLienProperty(linkedAddress, jobOwnerRow), [linkedAddress, jobOwnerRow])
  const live = useMemo(() => liveFilings(filings), [filings])
  // What went out (`lienMailProof.ts`): each recorded notice's mailed files, read off its desk item. A read that fails leaves the saved copy alone to show.
  const [trackingUnread, setTrackingUnread] = useState(false)
  const [conflicts, setConflicts] = useState<Array<{ filing_id: string; recipient: string }>>([])
  useEffect(() => {
    let current = true
    setTrackingUnread(false)
    setConflicts(previous => previous.length ? [] : previous)
    if (live.some(f => Array.isArray(f.sends) && f.sends.length)) {
      void withSupabaseRetry(() => supabase.rpc('lien_tracking_conflicts' as never, { p_job: job.id } as never), 'check envelope numbers')
        .then((rows: unknown) => { if (current && Array.isArray(rows)) setConflicts(rows) })
        .catch(() => { if (current) setTrackingUnread(true) })
    }
    return () => { current = false }
  }, [job.id, live])
  const [jobCopies, setJobCopies] = useState<JobMailedCopies>({})
  useEffect(() => {
    let on = true
    readJobMailedCopies(job.id).then(
      (rows) => on && setJobCopies(rows),
      () => undefined,
    )
    return () => {
      on = false
    }
  }, [job.id, filings])
  const liveNotices = live.filter((f) => f.kind === 'notice_53_056')
  const filedAffidavit = live.find(f => f.kind === 'affidavit' && f.filed_at && !f.served_at) ?? live.find((f) => f.kind === 'affidavit' && f.filed_at) ?? null
  // Each filed lien with its own release of record (`lienReleaseOfRecord.ts`), and the one the release tab is on: never just the first one found.
  const releaseTargetList = useMemo(
    () =>
      releaseTargets(
        live.filter((f) => f.kind === 'affidavit'),
        live.filter((f) => f.kind === 'release_of_record'),
      ),
    [live],
  )
  const releaseTarget = pickReleaseTarget(releaseTargetList, releaseTargetId, releaseLienId)
  // The tab holds the lien it stands on (finding 813): a release the county has just recorded must not hand the tab to the job's other lien.
  const releaseOnId = releaseTarget?.affidavit.id ?? null
  // A door pressed on another lien while the tab is drawn moves it to that lien.
  useEffect(() => {
    if (releaseLienId) setReleaseTargetId(releaseLienId)
  }, [releaseLienId])
  useEffect(() => {
    if (releaseOnId && releaseOnId !== releaseTargetId) setReleaseTargetId(releaseOnId)
  }, [releaseOnId, releaseTargetId])
  /** Open the service step on what the filing already holds, so a day recorded alone can take its receipts later. */
  const openServiceStep = () => {
    if (!filedAffidavit) return
    setServiceDate(filedAffidavit.served_at || todayYmd())
    setOwnerProof(serviceCopyDraft(filedAffidavit.sends, 'owner'))
    setOcProof(serviceCopyDraft(filedAffidavit.sends, 'original_contractor'))
    setRecordStep('affidavit_service')
  }
  /**
   * A copy's receipt on the service step (v2.7743). The form takes the link, as before. A receipt the filing already
   * holds also comes off the filing now, or gives way to the new one there, because Drive's trash refuses a file a
   * lien record still names. A receipt added in this form alone waits for the press below, as before. A write that
   * fails says why and rejects, so the receipt press leaves the file where it is.
   */
  const setServiceReceipt = async (of: 'owner' | 'original_contractor', draft: ServiceCopyDraft, set: (d: ServiceCopyDraft) => void, url: string) => {
    set({ ...draft, receiptUrl: url })
    const held = filedAffidavit ? serviceCopyDraft(filedAffidavit.sends, of).receiptUrl.trim() : ''
    if (!filedAffidavit || !held || held === url.trim()) return
    try {
      await keepLienCopyProof({ filingId: filedAffidavit.id, recipient: of, proof: { receiptUrl: url } })
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The lien did not take the change.'), 'error')
      throw e
    }
  }
  const anyAffidavit = live.find((f) => f.kind === 'affidavit') ?? null
  // The claim is the desk's: what the sent bills still owe, less a claim set by hand. This tab counted the job's whole balance and read no correction.
  const claim = useMemo(() => lienWindowClaim(job, claimCorrection), [job, claimCorrection])
  const claimNotes = useMemo(() => lienWindowClaimNotes(claim, job, claimCorrection, formatYmdMonthDay, { correctionUnread: claimCorrectionUnread }), [claim, job, claimCorrection, claimCorrectionUnread])
  const claimedAmount = claim.claimed.claim
  // Money holds the release: while the sent bills still owe, the tab holds its print and its save, unless a reason is typed.
  // A release waits for the bank (#437, piece 1): the bank's check deposits are read only when the bills read paid by a recent check.
  const releaseAsksBank = useMemo(() => releaseNeedsBank(claim.openBalance, job.payments ?? [], todayYmd()), [claim.openBalance, job.payments])
  const bankChecks = useBankChecks(releaseAsksBank, todayYmd(), (job.payments ?? []).map((p) => p.mercury_transaction_id))
  // The bank confirmed the funds, on a leader's, a controller's or a dev's word kept on the lien (#435, piece 4): the release may go before the bank's day.
  // It counts for the payment it was given for and no other (finding 1007), so a release carries the word only then.
  const releaseFunds = useMemo(() => fundsForPayment(payoffNote(releaseTarget?.affidavit.fields).funds, lastPayment(job.payments ?? [])), [releaseTarget, job.payments])
  // Only a leader, a controller or a dev lets a held release go: before a check clears (punch list #437, call 4, v2.8735), and with money still open (v2.8740).
  const mayReleaseAnyway = canReleaseAnyway(authRole)
  // Money still open is the office's override, behind the prompt with its three boxes (punch list #477). It is kept for one lien.
  const mayOverrideRelease = canOverrideRelease(authRole)
  const releaseOverrideKept = releaseOverride && releaseOverride.affidavitId === releaseTarget?.affidavit.id ? releaseOverride.record : null
  const releaseGate = useMemo(
    () => releaseMoneyGate({ open: claim.openBalance, payments: job.payments ?? [], todayYmd: todayYmd(), anywayReason: releaseAnyway ?? '', mayReleaseAnyway, mayOverride: mayOverrideRelease, override: releaseOverrideKept, bank: bankChecks, funds: releaseFunds }),
    [claim.openBalance, job.payments, releaseAnyway, mayReleaseAnyway, mayOverrideRelease, releaseOverrideKept, bankChecks, releaseFunds],
  )
  /** True once the boxed prompt has lifted the hold: the override is kept only at the save, so the paper waits for it. */
  const releaseOverridden = !releaseGate.hold && releaseGate.anyway === 'boxed'
  // Under the claim on both tabs: where the figure came from, so nobody prints it blind.
  const claimNoteLines = claimNotes.map((n) => (
    <span key={n.key} data-lien-window-claim-note={n.key} style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: n.tone === 'red' ? 'var(--text-red-700)' : 'var(--text-amber-700)' }}>
      {n.text}
    </span>
  ))
  const ownerName = lienPropertyOwnerDisplayName(property.owner)
  // Where a filed affidavit's copies go today (punch list #366): the property record's owner and the GC's own address, not the ones typed on the paper weeks ago.
  const serveTo = { owner: { name: ownerName, address: (property.owner.mailingAddress ?? '').trim() }, contractor: { name: originalContractorName, address: originalContractorAddress } }

  useEffect(() => {
    setRecordStep(null)
    setVoidPendingId(null)
    setFilingCounty(property.county)
  }, [activeTab, job.id, property.county])

  // A stop window's card, or a desk door, lands here (`lienMailProofDoor.ts`). An affidavit's print lands on **Print the
  // copies to mail**. Its mail number opens the service step at that copy's fields. Anything else lands on the paper's
  // row under Filings on this job, at the copy's line for a receipt. Each press lands once, when its tab and its filing are drawn. It stands after the effect above, which closes
  // any open step when the tab or the property's county arrives: a county read late closes the step again, so within a
  // few seconds of the landing the step is opened and lit once more.
  const landedAt = useRef(0)
  const landedWhen = useRef(0)
  const landUndo = useRef<(() => void) | null>(null)
  const releaseLandedAt = useRef(0)
  const affidavitLandedAt = useRef(0)
  // The undo also forgets the press, so a second mount of the same tabs (React's strict mode draws twice) lands again.
  useEffect(
    () => () => {
      landUndo.current?.()
      landedAt.current = 0
      releaseLandedAt.current = 0
      affidavitLandedAt.current = 0
    },
    [],
  )
  const filedAffidavitId = filedAffidavit?.id ?? null
  useEffect(() => {
    if (!land) return
    const again = landedAt.current === land.at
    const spot = lienMailProofWindowSpot(land)
    const focus = lienMailProofLandingFocus(land.lack)
    if (spot === 'service') {
      if (filedAffidavitId !== land.filingId || activeTab !== 'affidavit') return
      if (again && Date.now() - landedWhen.current > 8000) return
      landedAt.current = land.at
      if (!again) landedWhen.current = Date.now()
      openServiceStep()
      landUndo.current?.()
      landUndo.current = landOnWhenThere(() => document.querySelector<HTMLElement>(lienMailProofSelectors.serviceCopy(land.recipient)), { focus })
      return
    }
    if (again) return
    if (spot === 'print') {
      if (filedAffidavitId !== land.filingId || activeTab !== 'affidavit') return
      landedAt.current = land.at
      landUndo.current?.()
      landUndo.current = landOnWhenThere(() => document.querySelector<HTMLElement>(lienMailProofSelectors.servePress()))
      return
    }
    landedAt.current = land.at
    landUndo.current?.()
    landUndo.current = landOnWhenThere(() => (spot === 'copy' ? document.querySelector<HTMLElement>(lienMailProofSelectors.filingCopy(land.filingId, land.recipient)) : null) ?? document.querySelector<HTMLElement>(lienMailProofSelectors.filingRow(land.filingId)), { focus })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openServiceStep reads the filing this effect already waits for
  }, [land, filedAffidavitId, activeTab, job.id, property.county])

  // The head's release step (finding 804) lands on this tab's own work, so the press shows where to go on a tab already picked.
  const releaseSpot = lienReleaseTabSpot({ saved: Boolean(releaseTarget?.release), held: releaseGate.hold })
  useEffect(() => {
    if (!landRelease || activeTab !== 'release_record' || releaseLandedAt.current === landRelease.at) return
    releaseLandedAt.current = landRelease.at
    landUndo.current?.()
    landUndo.current = landOnWhenThere(() => document.querySelector<HTMLElement>(LIEN_RELEASE_TAB_SPOT_SELECTOR[releaseSpot]))
  }, [landRelease, activeTab, releaseSpot])
  // The head's affidavit step (v2.9230, finding 820) lands the same way, on the paper's own presses. A paper held by
  // its checks draws none of them, so the press lands on the first check that is not met (finding 891).
  useEffect(() => {
    if (!landAffidavit || activeTab !== 'affidavit' || affidavitLandedAt.current === landAffidavit.at) return
    affidavitLandedAt.current = landAffidavit.at
    landUndo.current?.()
    landUndo.current = landOnWhenThere(() => document.querySelector<HTMLElement>(LIEN_AFFIDAVIT_TAB_SPOT_SELECTOR) ?? document.querySelector<HTMLElement>(LIEN_AFFIDAVIT_TAB_HELD_SELECTOR))
  }, [landAffidavit, activeTab])

  // The desk holds this job's approved notice (v2.7516): this tab's print is a new, unsigned copy, and the tab says which paper to print.
  const deskPrintNote = useMemo(() => lienWindowPrintNote(deskNoticeState), [deskNoticeState])

  // ---------- documents ----------

  // The trade, never the job's name (v2.6118, as the desk's draft since v2.4719): a job is often named for its customer, and this tab's
  // affidavit swore "the kind of work … was: Bruce Hall"; its notice said plumbing on an electrical job.
  const tradeName = job.serviceType?.name
  const laborMaterials = useMemo(() => lienTradeWords(tradeName).laborMaterials, [tradeName])

  // The months this notice names, and the split a person typed for them on the desk (v2.3682): printed as *Of which, by month:*, as the desk's notice does.
  const noticeMonthKeys = useMemo(() => (noticeMonths && noticeMonths.length > 0 ? noticeMonths : clock.workMonth ? [clock.workMonth] : []), [noticeMonths, clock.workMonth])
  const claimSplitLine = useMemo(() => claimSplitWords(claimSplit(noticeMonthKeys, claimedAmount, claimCorrection?.perMonth)), [noticeMonthKeys, claimedAmount, claimCorrection])
  const noticeFields: LienNoticeFields = useMemo(
    () => ({
      noticeDate: todayYmd(),
      projectDescription: [job.job_name?.trim(), cleanStoredAddress(job.job_address)].filter(Boolean).join(' — '),
      claimantName: (issuer?.companyName ?? '').trim() || 'Click Plumbing and Electrical',
      laborMaterialsType: laborMaterials,
      originalContractorName,
      contractedWithIfDifferent: '',
      claimAmount: claimedAmount.toFixed(2),
      ...(claimSplitLine ? { claimSplit: claimSplitLine } : {}),
      contactPerson: signerNameFallback,
      claimantAddress: (issuer?.addressText ?? '').replace(/\r?\n/g, ', ').trim(),
      ...(homesteadStatementApplies(property) ? { homesteadStatement: true } : {}),
    }),
    [job, issuer, laborMaterials, originalContractorName, claimedAmount, claimSplitLine, signerNameFallback, property],
  )

  // The desk's own recipe fills the paper (v2.6809): this tab filled the fields by hand beside it, and a job with no clock hours printed
  // *from — through —* where the desk's draft swore its month; the original contractor's address was never handed over. The period is the
  // first approved day through the last, or the day set by hand (v2.6061), else the month the window's strip names.
  // The county the affidavit is signed in (punch list #314): Settings' county, typed over for this print when the notary is somewhere else.
  const signing = useLienSigningCounty(issuer)
  const affidavitIssuer = signing.issuer
  const affidavitFields: LienAffidavitFields = useMemo(() => {
    const days = workDays ?? job
    return buildLienWindowAffidavitFields({
      jobName: job.job_name,
      jobAddress: job.job_address,
      serviceTypeName: tradeName,
      isSub,
      originalContractorName,
      originalContractorAddress,
      ownerName,
      ownerAddress: property.owner.mailingAddress,
      county: property.county,
      legalDescription: property.legalDescription,
      customerName: job.customer_name,
      revenue: Number(job.revenue ?? 0),
      paymentsMade: Number(job.payments_made ?? 0),
      openBalance: claim.openBalance,
      claimAmountOff: claimCorrection?.amountOff,
      job: { created_at: job.created_at ?? null, first_work_date: days.first_work_date ?? null, last_work_date: days.last_work_date ?? null, lien_last_work_on: days.lien_last_work_on ?? null, invoices: job.invoices ?? null },
      workMonths,
      todayYmd: todayYmd(),
      noticesRecorded: liveNotices.length > 0,
      contactPerson: signerNameFallback,
      issuer: affidavitIssuer,
      form: affidavitForm,
      // The short form names the months and the sends of the notices recorded on the job.
      filings: live,
      homestead: property.homestead,
      // The months set by hand (v2.7270) stand in for the record's.
      monthsByHand: monthsByHand?.months ?? null,
    })
  }, [property, signerNameFallback, affidavitIssuer, job, tradeName, isSub, originalContractorName, originalContractorAddress, ownerName, claim.openBalance, claimCorrection, liveNotices.length, workDays, workMonths, affidavitForm, live, monthsByHand])

  /** The four facts a release draws from the records, as the records give them now (v2.9238: a saved release can take them again). */
  const releaseRecordNow: Record<ReleaseRecordFact, string> = useMemo(
    () => ({ county: releaseTarget?.affidavit?.county || property.county, ownerName, legalDescription: property.legalDescription, propertyAddress: cleanStoredAddress(job.job_address) }),
    [releaseTarget, property, ownerName, job.job_address],
  )
  const releaseFields: ReleaseOfRecordFields = useMemo(() => {
    const lienRow = releaseTarget?.affidavit ?? null
    const drawn: ReleaseOfRecordFields = {
      ...releaseRecordNow,
      claimantCompany: (issuer?.companyName ?? '').trim() || 'Click Plumbing and Electrical',
      claimantPersonName: signerNameFallback,
      recordingNumber: lienRow?.recording_number ?? '',
      filedDate: lienRow?.filed_at ?? '',
      paymentDate: releasePaymentDate,
    }
    // A release already saved prints as it was saved: its fields are the paper.
    const saved = releaseTarget?.release?.fields
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...drawn, ...(saved as Partial<ReleaseOfRecordFields>) } : drawn
  }, [releaseTarget, releaseRecordNow, issuer, signerNameFallback, releasePaymentDate])

  // Letterhead + reference strip (v2.2663): the same issuer block invoices use.
  const docExtras: FilingDocExtras = useMemo(
    () => ({
      letterhead: filingLetterheadFromIssuer(issuer),
      refItems: [
        `Job #${jobNumber}`,
        ...(noticeMonths && noticeMonths.length > 0 ? [`Work months ${noticeMonths.join(', ')}`] : clock.workMonth ? [`Work month ${clock.workMonth}`] : []),
        demandDate(todayYmd()),
        ...(activeTab === 'notice' && enclosedDocs.length > 0 ? [noticeEnclosureRefItem(enclosedDocs)] : []),
      ],
    }),
    [issuer, jobNumber, clock.workMonth, noticeMonths, activeTab, enclosedDocs],
  )

  // The pay page (v2.3758): one code per enclosed Stripe bill, behind the notice, in front of the invoices.
  const payRows = useMemo(() => payPageRows(enclosedDocs), [enclosedDocs])
  const [payAssets, setPayAssets] = useState<PayPageAssets>({})
  useEffect(() => {
    let cancelled = false
    if (!payRows.some((r) => r.payable)) {
      setPayAssets({})
      return
    }
    void buildPayPageAssets(payRows)
      .then((a) => {
        if (!cancelled) setPayAssets(a)
      })
      .catch(() => {
        if (!cancelled) setPayAssets({})
      })
    return () => {
      cancelled = true
    }
  }, [payRows])
  const payBlocks = useMemo(
    () =>
      payPageBlocks({
        rows: payRows,
        assets: payAssets,
        copy: 'owner',
        copyLabel: '',
        gcName: originalContractorName,
        claimantName: noticeFields.claimantName,
        contactPerson: noticeFields.contactPerson,
        phone: (issuer?.phone ?? '').trim(),
        extras: docExtras,
        // This window prints no cover letter, so its pay page never names one (v2.7514).
        coverLetter: false,
      }),
    [payRows, payAssets, originalContractorName, noticeFields.claimantName, noticeFields.contactPerson, issuer, docExtras],
  )
  const payPagePdf = useCallback(async (): Promise<Blob | null> => (payBlocks.length ? filingDocPdfBlob(payBlocks, { footer: filingDocFooter('notice_53_056') }) : null), [payBlocks])

  const currentDoc: { blocks: FilingDocBlock[]; title: string; kind: 'notice_53_056' | 'affidavit' | 'release_of_record' } | null = useMemo(() => {
    if (activeTab === 'notice') return { blocks: buildLienNoticeBlocks(noticeFields, docExtras), title: `§ 53.056 Notice — Job ${jobNumber}`, kind: 'notice_53_056' }
    if (activeTab === 'affidavit') return { blocks: buildLienAffidavitBlocks(affidavitFields, docExtras), title: `Lien Affidavit — Job ${jobNumber}`, kind: 'affidavit' }
    if (activeTab === 'release_record' && releaseTarget) return { blocks: buildReleaseOfRecordBlocks(releaseFields, docExtras), title: `Release of Recorded Lien — Job ${jobNumber}`, kind: 'release_of_record' }
    return null
  }, [activeTab, noticeFields, affidavitFields, releaseFields, releaseTarget, jobNumber, docExtras])

  // ---------- gates ----------

  const homesteadUnanswered = homesteadQuestionOpen({ propertyKind: property.propertyKind, homestead: property.homestead, answered: property.homesteadAnswered })
  // Punch list #314: a mechanic's lien does not attach to public property. Every name the record gives is asked, not the one the paper prints.
  const ownerPublic = lienOwnerIsPublic([property.owner.ownerName, property.owner.ownerCompany], property.publicAnswer)
  const affidavitGates: { ok: boolean; label: string }[] = [
    ...(ownerPublic ? [{ ok: false, label: PUBLIC_OWNER_DESK_SENTENCE }] : []),
    { ok: Boolean(ownerName && property.owner.mailingAddress), label: ownerName ? `Owner of record — ${ownerName}${property.owner.mailingAddress ? '' : ' (mailing address missing)'}` : 'Owner of record with mailing address' },
    {
      ok: Boolean(property.county && property.legalDescription),
      label: property.county || property.legalDescription ? `County + legal description${linkedAddress ? ` — missing ${customerAddressLienGaps(linkedAddress).filter((g) => g !== 'owner of record' && g !== 'owner mailing address').join(', ') || 'nothing'}` : ''}` : 'County + legal description (link a property record)',
    },
    // Punch list #305: the paper gives the hiring party's and the original contractor's last known address, both the GC on a job under one.
    contractorAddressGate({ isSub, hasAddress: originalContractorAddressRead ? Boolean(originalContractorAddress.trim()) : undefined }),
    { ok: !isSub || liveNotices.length > 0, label: isSub ? `§ 53.056 notice recorded${liveNotices.length > 0 ? ` — ${liveNotices.length} on file` : ''}` : 'No monthly notice required (original contractor)' },
    // Punch list #305: nobody asked is not a no. A residential property holds until the homestead question has a yes or a no on its record.
    {
      ok: !property.homestead && !homesteadUnanswered,
      label: property.homestead ? 'Homestead: lien rights require a pre-work contract signed by both spouses and RECORDED with the county (§ 53.254) — the app cannot paper over this; talk to your attorney' : homesteadUnanswered ? HOMESTEAD_QUESTION_GATE_LABEL : 'Not a homestead',
    },
  ]
  const affidavitReady = affidavitGates.every((g) => g.ok)
  // The months the paper swears: the notice check and the notice record (punch list #322) both read them.
  const swornMonths = useMemo(() => {
    const days = workDays ?? job
    return lienWindowSwornMonths({ job: { created_at: job.created_at ?? null, first_work_date: days.first_work_date ?? null, last_work_date: days.last_work_date ?? null, lien_last_work_on: days.lien_last_work_on ?? null, invoices: job.invoices ?? null }, workMonths, isSub, todayYmd: todayYmd(), filings: live, monthsByHand: monthsByHand?.months ?? null })
  }, [workDays, job, workMonths, isSub, live, monthsByHand])
  // The job's own work months ride along (punch list #356), so a paper that swears none while a notice is on record says why.
  const workMonthKeys = useMemo(() => {
    const days = workDays ?? job
    return lienWindowWorkMonths({ job: { created_at: job.created_at ?? null, first_work_date: days.first_work_date ?? null, last_work_date: days.last_work_date ?? null, lien_last_work_on: days.lien_last_work_on ?? null, invoices: job.invoices ?? null }, workMonths, isSub, todayYmd: todayYmd() })
  }, [workDays, job, workMonths, isSub])
  const noticeCheckLines = useMemo(() => lienNoticeCheckLines(lienAffidavitNoticeCheck({ isSub, propertyKind: property.propertyKind, months: swornMonths, filings: live, work: workMonthKeys })), [isSub, property.propertyKind, swornMonths, live, workMonthKeys])
  // The paper's month is a stand-in, from a bill or the job's creation (v2.7224): flagged here, on the help sheet and on the notice record, never held.
  const monthStandIn = useMemo(() => {
    const days = workDays ?? job
    const last = lienWindowLastMonth({ workMonths, job: { created_at: job.created_at ?? null, last_work_date: days.last_work_date ?? null, lien_last_work_on: days.lien_last_work_on ?? null, invoices: job.invoices ?? null } })
    return lienStandInSourceOf(last.fromCreation, last.fromBill)
  }, [workDays, job, workMonths])
  // That month confirmed by a person (v2.7280, the Lien desk's pane): the flag turns quiet here, on the help sheet and on the notice record. Read off the job row with the columns' absence tolerated.
  const monthChecked = useMemo(() => {
    const days = workDays ?? job
    const last = lienWindowLastMonth({ workMonths, job: { created_at: job.created_at ?? null, last_work_date: days.last_work_date ?? null, lien_last_work_on: days.lien_last_work_on ?? null, invoices: job.invoices ?? null } })
    return lienMonthCheckedFor({ source: monthStandIn, month: last.lastMonth, check: parseLienMonthCheck(job) })
  }, [workDays, job, workMonths, monthStandIn])
  const monthCheck = useMemo(() => (monthChecked ? lienMonthCheckedSheetRow(monthChecked, formatYmdMonthDay) : null), [monthChecked])
  const standInFlag = monthChecked ? '' : lienStandInFlag(monthStandIn)
  const monthMatchWarning =
    isSub && liveNotices.length > 0 && clock.workMonth && !liveNotices.some((f) => (f.months_covered ?? []).includes(clock.workMonth))
      ? affidavitFields.form === 'short'
        ? `No recorded notice names ${clock.workMonth} (the last work month). The affidavit names only the months a recorded notice names. Confirm coverage before it is sworn.`
        : `No recorded notice names ${clock.workMonth} (the last work month) — confirm coverage before swearing ¶9.`
      : ''

  // ---------- actions ----------

  // The invoice behind the notice (v2.3437, § 53.056(a-3)): print pages after the notice, PDF pages merged behind it.
  const noticeEnclosureHtml = useCallback(
    (html: string): string => {
      if (!currentDoc || currentDoc.kind !== 'notice_53_056' || enclosedDocs.length === 0) return html
      const pay = payBlocks.length ? `<section style="page-break-before:always;margin-top:3rem">${filingDocHtml(payBlocks)}</section>` : ''
      const sections = noticeInvoicePrintSections(enclosedDocs)
        .map((sec) => `<section style="page-break-before:always;margin-top:3rem">${sec}</section>`)
        .join('')
      return appendToFilingPrintHtml(html, `${pay}${sections}`)
    },
    [currentDoc, enclosedDocs, payBlocks],
  )
  const withNoticeEnclosure = useCallback(
    async (blob: Blob): Promise<Blob> => {
      if (!currentDoc || currentDoc.kind !== 'notice_53_056' || enclosedDocs.length === 0) return blob
      const pay = await payPagePdf()
      const notice = pay ? await mergePdfBlobs([blob, pay]) : blob
      const inputs = await noticeInvoiceExhibitInputs(enclosedDocs, buildPhysicalInvoicePdfBlob)
      return (await buildDemandLetterPacket(notice, inputs)).blob
    },
    [currentDoc, enclosedDocs, payPagePdf],
  )

  // The short affidavit prints on its tight sheet, one page for the notary (v2.6895).
  const printOptions = useMemo(() => (currentDoc?.kind === 'affidavit' ? lienAffidavitPrintOptions(affidavitFields) : undefined), [currentDoc, affidavitFields])
  // The same paper laid out as the printer will, for the line that says when it takes a second sheet (v2.6896).
  // The notice is left out: its pay page and invoices print behind it, so it is never one sheet.
  const sheetNote = useMemo(
    () => (currentDoc && currentDoc.kind !== 'notice_53_056' ? <FilingSheetNote sheetHtml={filingDocPrintHtml(currentDoc.blocks, currentDoc.title, filingDocFooter(currentDoc.kind), { ...printOptions, sheet: true })} /> : null),
    [currentDoc, printOptions],
  )

  // The affidavit's help sheet (punch list #314): the job's facts as the paper states them, so the sheet and the paper agree.
  const [helpSheetOn, setHelpSheetOn] = useLienHelpSheetChoice()
  const askFor = useLienAskPeople()
  const helpPaper = useMemo(
    () =>
      lienHelpPaperFromFields({
        jobLabel: [jobNumber, job.job_name?.trim()].filter(Boolean).join(' · '),
        fileBy: clock.filingDeadline ? demandDate(clock.filingDeadline) : '',
        claimWords: demandMoney(affidavitFields.unpaidAmount),
        fields: affidavitFields,
        // What the sheet says the app checked: the property record's own marks, and the notice behind each sworn month.
        checked: { propertyKind: property.propertyKind, homestead: property.homestead, noticeLines: noticeCheckLines, monthStandIn, monthCheck },
        // The clerk as Settings hold it, and who to ask: the job's lien leader, or the dev (changes 9 and 10).
        clerk: lienClerkFor(issuer?.countyClerksText, affidavitFields.county),
        ask: askFor(job.master_user_id ?? null),
      }),
    [jobNumber, job.job_name, job.master_user_id, clock.filingDeadline, affidavitFields, property.propertyKind, property.homestead, noticeCheckLines, monthStandIn, monthCheck, issuer?.countyClerksText, askFor],
  )

  // The notice as the run builds one (the owner, 2026-11-16): a set for each envelope, each behind the run's own divider.
  // The pages, the holds and the dividers come from the run's builders, so one notice printed here and the same
  // notice printed in the run are the same pages. The notice here is drawn fresh from the job, so no signature prints:
  // the desk's signature is bound to its own approved draft, not to this paper. `signature` is left out, never null,
  // which the run reads as unsigned and holds.
  const [ownerReview, setOwnerReview] = useState<OwnerReview | null>(null)
  useEffect(() => {
    let active = true
    setOwnerReview(null)
    void readOwnerReview(job.id).then(review => { if (active) setOwnerReview(review) }).catch(() => undefined)
    return () => { active = false }
  }, [job.id, linkedAddress, jobOwnerRow])
  const ownerHold = ownerReviewHold({ ownerReview, job_address: job.job_address }, linkedAddress, property.owner)
  const oneOffNotice = useMemo((): RunNotice => {
    const recipients: RunRecipient[] = [{ key: 'owner', label: 'Owner of record', name: ownerName.trim(), address: (property.owner.mailingAddress ?? '').trim(), email: '', method: 'certified_mail', tracking: '' }]
    if (originalContractorName.trim()) recipients.push({ key: 'original_contractor', label: 'Original contractor', name: originalContractorName.trim(), address: affidavitFields.originalContractorAddress.trim(), email: '', method: 'certified_mail', tracking: '' })
    return {
      itemId: `window:${job.id}`,
      jobId: job.id,
      kind: 'notice_53_056',
      label: [jobNumber, job.job_name?.trim()].filter(Boolean).join(' · '),
      jobNumber,
      months: noticeMonthKeys,
      amount: Number(noticeFields.claimAmount) || 0,
      fields: noticeFields,
      extras: docExtras,
      coverNote: null,
      coverLetter: null,
      recipients,
      ownerUnconfirmed: Boolean(ownerHold),
      ownerHold,
    }
  }, [ownerHold, ownerName, property.owner.mailingAddress, originalContractorName, affidavitFields.originalContractorAddress, job.id, job.job_name, jobNumber, noticeMonthKeys, noticeFields, docExtras])
  const oneOffPlan = useMemo(() => {
    const invoiceSections = enclosedDocs.length > 0 ? { [job.id]: noticeInvoicePrintSections(enclosedDocs) } : undefined
    // Each copy's pay page by the run's own rule: the owner's copy carries it, the contractor's as the run decides.
    const pay: Partial<Record<RunRecipient['key'], string>> = {}
    if (enclosedDocs.length > 0) {
      for (const r of oneOffNotice.recipients) {
        const blocks = runPayPageBlocks(oneOffNotice, r, payRows, payAssets, (issuer?.phone ?? '').trim())
        if (blocks.length) pay[r.key] = filingDocHtml(blocks)
      }
    }
    const payPages: RunPayPages | undefined = Object.keys(pay).length ? { [job.id]: pay } : undefined
    return lienNoticeOneOffPlan(oneOffNotice, invoiceSections, payPages)
  }, [oneOffNotice, enclosedDocs, job.id, payRows, payAssets, issuer?.phone])

  // The notice's help sheet (punch list #314): the notice's own facts, the two addresses its copies go to, and the last day to mail.
  const helpNotice = useMemo((): LienHelpNotice => {
    const mailBy = lienHelpNoticeMailBy(noticeMonthKeys, property.propertyKind, todayYmd())
    return {
      jobLabel: [jobNumber, job.job_name?.trim()].filter(Boolean).join(' · '),
      jobNumber,
      mailByYmd: mailBy.ymd,
      printedYmd: todayYmd(),
      signed: false,
      envelopes: oneOffPlan.bundles.map((b) => ({ n: b.env.n, who: b.env.label, name: b.env.name, address: b.env.address })),
      held: oneOffPlan.held.map((h) => ({ who: h.env.label, name: h.env.name, why: h.why })),
      propertyAddress: affidavitFields.propertyAddress.trim(),
      claim: demandMoney(noticeFields.claimAmount),
      mailBy: mailBy.ymd ? demandDate(mailBy.ymd) : '',
      mailByPassed: mailBy.passed,
      // The name alone: the paper's contact line can carry a title after a comma (*Sam Rivera, Master Plumber*).
      signer: noticeFields.contactPerson.split(',')[0]!.trim(),
      ownerName: ownerName.trim(),
      ownerAddress: (property.owner.mailingAddress ?? '').trim(),
      contractorName: originalContractorName.trim(),
      contractorAddress: affidavitFields.originalContractorAddress.trim(),
      invoices: enclosedDocs.length,
      ask: askFor(job.master_user_id ?? null),
    }
  }, [noticeMonthKeys, property.propertyKind, property.owner.mailingAddress, jobNumber, job.job_name, job.master_user_id, affidavitFields.propertyAddress, affidavitFields.originalContractorAddress, noticeFields.claimAmount, noticeFields.contactPerson, ownerName, originalContractorName, enclosedDocs.length, askFor, oneOffPlan])

  // The notice record (punch list #322): what was mailed before this paper, read off every filing on the job (the voided ones are counted, never shown).
  // Null on a job contracted with the owner, which owes no monthly notice.
  const [noticeRecordOn, setNoticeRecordOn] = useLienNoticeRecordChoice()
  const noticeRecord = useMemo(
    () => lienNoticeRecord({ isSub, propertyKind: property.propertyKind, swornMonths, filings, paperMonthsWords: affidavitFields.workMonthsWords ?? '', paperNoticesWords: affidavitFields.noticesSentWords ?? '', workStart: affidavitFields.workStart, workEnd: affidavitFields.workEnd, monthStandIn, monthCheck }),
    [isSub, property.propertyKind, swornMonths, filings, affidavitFields.workMonthsWords, affidavitFields.noticesSentWords, affidavitFields.workStart, affidavitFields.workEnd, monthStandIn, monthCheck],
  )

  /** The notice's print: every envelope that can go, or with `only` one envelope's divider and pages again. */
  const printNoticeEnvelopes = useCallback(
    (only?: number) => {
      if (oneOffPlan.press.dead) {
        showToast(oneOffPlan.held[0]?.why ?? 'Nothing here can be printed yet.', 'error')
        return
      }
      const title = `§ 53.056 Notice — Job ${jobNumber}`
      const sheetHtml = helpSheetOn ? `<style>${LIEN_HELP_STYLES}</style>${lienHelpNoticeSheetHtml(helpNotice, demandDate(todayYmd()), { guideCode: lienHelpGuideCode(), recordCode: lienHelpNoticeRecordCode(job.id) })}` : undefined
      if (!openHtmlPrintWindow(lienOneOffPrintHtml(oneOffPlan, { issuer, title, ...(sheetHtml ? { sheetHtml } : {}), ...(only ? { only } : {}) }))) {
        showToast('Popup blocked — allow popups to print.', 'error')
        return
      }
      // A print counts as a send (docs/SENT_COPIES.md): what went in the envelopes, once.
      void fileSentCopy({ kind: 'lien_notice_53_056', title, jobIds: [job.id], how: 'print', sourceSnapshot: lienPrintSourceSnapshot([{ kind: 'notice', jobIds: [job.id], itemIds: [], fields: lienNoticePrintFields(noticeFields) }]) }, { html: lienOneOffFiledHtml(oneOffPlan, title, only) })
    },
    [oneOffPlan, jobNumber, helpSheetOn, helpNotice, job.id, issuer, showToast, noticeFields],
  )

  const checkThenPrint = (perform: () => unknown) => {
    if (filedAffidavit) return
    void requireReviewed(job.id, affidavitFields).then(perform).catch(err => showToast(formatErrorMessage(err, 'Review the affidavit again.'), 'error'))
  }

  const printDoc = useCallback(() => {
    if (!currentDoc) return
    const paperHtml = noticeEnclosureHtml(filingDocPrintHtml(currentDoc.blocks, currentDoc.title, filingDocFooter(currentDoc.kind), printOptions))
    // An affidavit's copy keeps what the paper swore (punch list #362, step 7), as the batch's copy does.
    const filing = { kind: `lien_${currentDoc.kind}`, title: currentDoc.title, jobIds: [job.id], ...(currentDoc.kind === 'affidavit' ? { sourceSnapshot: lienPrintSourceSnapshot([lienAffidavitPrintPaper({ jobId: job.id, fields: affidavitFields })]) } : {}) }
    // A short-form affidavit prints behind its help sheet (punch list #314) and its notice record (punch list #322), each when its box is ticked.
    // Neither is the paper: the copy filed on the job is the paper alone.
    // Behind the record, a copy of each notice as its row keeps it (the owner, 2026-11-12: "I want to see copies of what was sent").
    const recordPage = currentDoc.kind === 'affidavit' && affidavitFields.form === 'short' && noticeRecordOn && noticeRecord
      ? lienNoticeRecordSheetHtml({ jobLabel: helpPaper.jobLabel, propertyAddress: helpPaper.propertyAddress, ownerName: helpPaper.ownerName, contractorName: helpPaper.contractorName, claim: helpPaper.claim }, noticeRecord, demandDate(todayYmd()), { jobCode: lienHelpRecordCode(job.id), copiesFollow: lienNoticeCopyNotices(noticeRecord).length }) +
        lienNoticeCopiesHtml(noticeRecord, { jobLabel: helpPaper.jobLabel, refJob: `Job #${jobNumber}`, letterhead: docExtras.letterhead, todayYmd: todayYmd() })
      : ''
    if (currentDoc.kind === 'affidavit' && affidavitFields.form === 'short' && (helpSheetOn || recordPage)) {
      const cover = helpSheetOn ? lienHelpCoverSheetHtml(helpPaper, demandDate(todayYmd()), { guideCode: lienHelpGuideCode(), recordCode: lienHelpRecordCode(job.id), recordFollows: Boolean(recordPage) }) : ''
      if (!openHtmlPrintWindow(prependToFilingPrintHtml(paperHtml, `${cover}${recordPage}`, LIEN_HELP_STYLES + LIEN_RECORD_STYLES))) {
        showToast('Popup blocked — allow popups to print.', 'error')
        return
      }
      void fileSentCopy({ ...filing, how: 'print' }, { html: paperHtml })
      return
    }
    // A § 53.056 notice prints a set for each envelope, each behind its divider, behind one help sheet when its box is
    // ticked (the owner, 2026-11-16). The copy filed on the job is the sets alone, filed once: never the sheet, never a divider.
    if (currentDoc.kind === 'notice_53_056') {
      printNoticeEnvelopes()
      return
    }
    // A print counts as a send (docs/SENT_COPIES.md): the paper is filed on the job as it printed.
    const ok = printAndFile(paperHtml, filing)
    if (!ok) showToast('Popup blocked — allow popups to print.', 'error')
    // True when the paper went to the printer: a saved release is then marked as out for the notary (v2.9224).
    return ok
  }, [currentDoc, noticeEnclosureHtml, showToast, job.id, jobNumber, docExtras.letterhead, printOptions, affidavitFields, helpSheetOn, helpPaper, noticeRecordOn, noticeRecord, printNoticeEnvelopes])

  // A guide copy (punch list #314): the paper with a mark beside each blank and the notes down the side. It is a copy to learn from, never signed or filed, so nothing is filed on the job.
  const printGuideCopy = useCallback(() => {
    if (!currentDoc || currentDoc.kind !== 'affidavit') return
    const page = lienHelpPrintHtml(lienHelpGuideCopyHtml(filingDocHtml(currentDoc.blocks), helpPaper, { guideCode: lienHelpGuideCode() }), `Guide copy — Job ${jobNumber}`)
    if (!openHtmlPrintWindow(page)) showToast('Popup blocked — allow popups to print.', 'error')
  }, [currentDoc, helpPaper, jobNumber, showToast])

  const downloadPdf = useCallback(async () => {
    if (!currentDoc || pdfBusy) return
    if (currentDoc.kind === 'notice_53_056' && ownerHold) {
      showToast(ownerHold, 'error')
      return
    }
    setPdfBusy(true)
    try {
      const blob = await withNoticeEnclosure(await filingDocPdfBlob(currentDoc.blocks, { footer: filingDocFooter(currentDoc.kind) }))
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filingPdfFilename(currentDoc.kind, jobNumber)
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      // A downloaded release is a copy that left the office, as a printed one is (v2.9224, finding 815): until then
      // it filed nothing, so a check that came back read as if no release had gone out.
      if (currentDoc.kind === 'release_of_record') void fileSentCopy({ kind: `lien_${currentDoc.kind}`, title: currentDoc.title, jobIds: [job.id], how: 'download' }, { blob, fileName: filingPdfFilename(currentDoc.kind, jobNumber), contentType: 'application/pdf' })
      return true
    } catch {
      showToast('Could not build the PDF.', 'error')
    } finally {
      setPdfBusy(false)
    }
  }, [currentDoc, jobNumber, pdfBusy, showToast, withNoticeEnclosure, job.id, ownerHold])

  const insertFiling = useCallback(
    async (payload: Record<string, unknown>, successMsg: string): Promise<boolean> => {
      if (busy) return false
      setBusy(true)
      try {
        await withSupabaseRetry<{ id: string }>(
          () =>
            supabase
              .from('job_lien_filings')
              .insert({ job_id: job.id, created_by: authUser?.id ?? null, ...filingDocumentPayload({ url: docUrl, note: docNote }), ...payload } as never)
              .select('id')
              .single(),
          'record lien filing',
        )
        showToast(successMsg, 'success')
        setRecordStep(null)
        setDocUrl('')
        setDocNote('')
        onChanged()
        return true
      } catch (e) {
        // The database's rule refused a second live release for a lien (finding 817, v2.9240): read the job again, so the saved one draws.
        if (isOneLiveReleaseRefusal(e)) {
          showToast(RELEASE_OF_RECORD_WORDS.alreadyReleased, 'error')
          spendReleaseGoAhead()
          onChanged()
        } else showToast(formatErrorMessage(e, 'Could not save the record.'), 'error')
        return false
      } finally {
        setBusy(false)
      }
    },
    [busy, job.id, authUser?.id, docUrl, docNote, showToast, onChanged, spendReleaseGoAhead],
  )

  /** Email a recipient the notice PDF via the send-lien-filing-email edge fn; returns the resend id. */
  const emailNoticeTo = useCallback(
    async (toEmail: string, recipientLabel: string): Promise<string> => {
      const form = await filingDocPdfBlob(buildLienNoticeBlocks(noticeFields, docExtras), { footer: filingDocFooter('notice_53_056') })
      const pay = enclosedDocs.length > 0 ? await payPagePdf() : null
      const notice = pay ? await mergePdfBlobs([form, pay]) : form
      const blob = enclosedDocs.length > 0 ? (await buildDemandLetterPacket(notice, await noticeInvoiceExhibitInputs(enclosedDocs, buildPhysicalInvoicePdfBlob))).blob : notice
      const buf = new Uint8Array(await blob.arrayBuffer())
      let binary = ''
      for (let i = 0; i < buf.length; i += 0x8000) binary += String.fromCharCode(...buf.subarray(i, i + 0x8000))
      const pdfBase64 = btoa(binary)
      const { data, error } = await supabase.functions.invoke('send-lien-filing-email', {
        body: {
          job_id: job.id,
          to_email: toEmail,
          recipient_label: recipientLabel,
          pdf_base64: pdfBase64,
          pdf_filename: filingPdfFilename('notice_53_056', jobNumber),
        },
      })
      if (error || (data as { error?: string } | null)?.error) {
        throw new Error((data as { error?: string } | null)?.error || 'send failed')
      }
      return ((data as { resend_email_id?: string | null } | null)?.resend_email_id ?? '') || 'sent'
    },
    [noticeFields, docExtras, enclosedDocs, job.id, jobNumber, payPagePdf],
  )

  const recordNoticeSends = useCallback(async () => {
    if (busy) return
    setBusy(true)
    try {
      if (conflictingTracking([{ ...ownerSend, recipient: 'owner' }, { ...ocSend, recipient: 'original_contractor' }])) throw new Error(TRACKING_CONFLICT)
      const finalSends: Array<{ recipient: string; method: string; tracking: string; sent_on: string }> = []
      for (const [recipient, draft, toEmail] of [
        ['owner', ownerSend, ownerEmail],
        ['original_contractor', ocSend, originalContractorEmail],
      ] as const) {
        let tracking = draft.tracking
        if (draft.method === 'email') {
          if (!toEmail) throw new Error(`No email on file for the ${recipient.replace(/_/g, ' ')}`)
          const resendId = await emailNoticeTo(toEmail, recipient)
          tracking = `resend:${resendId} → ${toEmail}`
        }
        finalSends.push({ recipient, method: draft.method, tracking, sent_on: draft.sentOn })
      }
      // Each copy's receipt photo rides on its send, the key a filed affidavit's copies already use.
      const sends = noticeSendsWithReceipts(finalSends, { owner: ownerSend.method === 'email' ? '' : ownerSend.receiptUrl, original_contractor: ocSend.method === 'email' ? '' : ocSend.receiptUrl })
      await withSupabaseRetry<{ id: string }>(
        () =>
          supabase
            .from('job_lien_filings')
            .insert({
              job_id: job.id,
              created_by: authUser?.id ?? null,
              kind: 'notice_53_056',
              amount: claimedAmount,
              months_covered: noticeMonthKeys,
              fields: JSON.parse(JSON.stringify(noticeFields)),
              sends,
              ...filingDocumentPayload({ url: docUrl, note: docNote }),
            } as never)
            .select('id')
            .single(),
        'record lien notice',
      )
      showToast('Notice recorded for both recipients — the notice watch is satisfied for this month.', 'success')
      setRecordStep(null)
      setDocUrl('')
      setDocNote('')
      onChanged()
    } catch (e) {
      showToast(e instanceof Error && e.message ? e.message : 'Could not record the notice.', 'error')
    } finally {
      setBusy(false)
    }
  }, [busy, ownerSend, ocSend, ownerEmail, originalContractorEmail, emailNoticeTo, job.id, authUser?.id, claimedAmount, noticeMonthKeys, noticeFields, docUrl, docNote, showToast, onChanged])

  const recordAffidavitFiling = () =>
    insertFiling(
      {
        kind: 'affidavit',
        // The amount the recorded paper swears, to the cent.
        amount: Number(affidavitFields.unpaidAmount),
        fields: JSON.parse(JSON.stringify(affidavitFields)),
        county: filingCounty.trim(),
        recording_number: filingNumber.trim(),
        filed_at: filingDate || null,
        serve_due: filingDate ? serveDueForFiling(filingDate) : null,
      },
      `Filing recorded — serve the owner and contractor by ${demandDate(serveDueForFiling(filingDate))}.`,
    )

  const recordService = useCallback(async () => {
    if (!filedAffidavit || busy) return
    // A job contracted with the owner mails one copy; a job under a GC mails the contractor's too (§ 53.055).
    const sends = serviceSends({ servedOn: serviceDate, owner: ownerProof, contractor: isSub ? ocProof : null })
    if (conflictingTracking(sends)) return showToast(TRACKING_CONFLICT, 'error')
    setBusy(true)
    try {
      await withSupabaseRetry(
        () => supabase.from('job_lien_filings').update({ served_at: serviceDate || null, sends: JSON.parse(JSON.stringify(sends)) }).eq('id', filedAffidavit.id),
        'record lien service',
      )
      showToast(serviceSavedWords(sends, isSub), 'success')
      setRecordStep(null)
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, LIEN_SERVE_FORM_WORDS.failed), 'error')
    } finally {
      setBusy(false)
    }
  }, [filedAffidavit, busy, serviceDate, ownerProof, ocProof, isSub, showToast, onChanged])

  /** Save the release of the lien the tab is on. It names its affidavit, and a lien that has a release takes no second one. */
  /** One save at a time (finding 817, v2.9240): a second press while the first is still asking the database does nothing. */
  const releaseSaving = useRef(false)
  const recordRelease = async () => {
    if (!releaseTarget || releaseTarget.release || releaseGate.hold || releasePaymentDayCheck(releasePaymentDate, todayYmd())) return
    // A date before the lien was filed waits for its one answer (v2.9216).
    if (releasePaymentDayAsk(releasePaymentDate, releaseTarget.affidavit.filed_at, releaseDayKept === releasePaymentDayKey(releaseTarget.affidavit.id, releasePaymentDate))) return
    if (releaseSaving.current) return
    releaseSaving.current = true
    try {
      // One live release a lien: asked of the database, since the window's own list can be old or unread.
      const live = await withSupabaseRetry(
        () => supabase.from('job_lien_filings').select('id').eq('job_id', job.id).eq('kind', 'release_of_record').is('voided_at', null).eq('fields->>releasesFilingId', releaseTarget.affidavit.id).limit(1),
        'save the release: look for one already saved',
      )
      if (((live ?? []) as unknown[]).length > 0) {
        showToast(RELEASE_OF_RECORD_WORDS.alreadyReleased, 'error')
        spendReleaseGoAhead()
        onChanged()
        return
      }
      if (await saveRelease()) spendReleaseGoAhead()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save the record.'), 'error')
    } finally {
      releaseSaving.current = false
    }
  }
  const saveRelease = async (): Promise<boolean> => {
    if (!releaseTarget) return false
    return insertFiling(
      {
        kind: 'release_of_record',
        amount: 0,
        fields: releaseSaveFields(JSON.parse(JSON.stringify(releaseFields)) as Record<string, unknown>, releaseTarget.affidavit.id, releaseAnyway ?? '', releaseGate.why, releaseFunds, releaseOverridden ? releaseOverrideKept : null),
        county: releaseFields.county,
        // The affidavit's number, as every older release row holds it. The release's own is `fields.releaseInstrument`.
        recording_number: releaseFields.recordingNumber,
      },
      'Release saved. Sign it before a notary, then record it at the county.',
    )
  }
  /** The county's stamp on a saved release: its own instrument number, or the day the clerk recorded it. A failure is thrown, so the open field says why. */
  const keepReleaseStamp = async (change: { instrument?: string; day?: string }) => {
    const release = releaseTarget?.release
    if (!release) return
    // The row is read fresh (finding 819): the patch was built on the window's copy of the facts, so keeping the
    // instrument number wrote that whole copy back and lost a fact another screen had kept in the meantime, the
    // notary's day, the copies' day or the mark of a check that came back.
    const read = await withSupabaseRetry(() => supabase.from('job_lien_filings').select('id, filed_at, voided_at, fields').eq('id', release.id).maybeSingle(), 'record the release’s stamp: read it first')
    const row = read as { filed_at: string | null; voided_at: string | null; fields: unknown } | null
    if (!row || row.voided_at) throw new Error(RELEASE_OF_RECORD_WORDS.releaseGone)
    await withSupabaseRetry(() => supabase.from('job_lien_filings').update(releaseStampPatch({ fields: row.fields }, change) as never).eq('id', release.id), 'record the release’s stamp')
    showToast(RELEASE_OF_RECORD_WORDS.stampKept, 'success')
    onChanged()
  }

  /**
   * Correct a saved release's payment date where it stands (v2.9219, punch list #479 step 4): until then the only way
   * was to void the release and make it again. The row is read fresh first, so a release the county has recorded since,
   * or one voided in another window, takes no change, and the write carries the row's facts as they stand now.
   */
  const keepReleasePaymentDate = async (day: string) => {
    const release = releaseTarget?.release
    if (!release) return
    const read = await withSupabaseRetry(() => supabase.from('job_lien_filings').select('id, filed_at, voided_at, fields').eq('id', release.id).maybeSingle(), 'correct the release: read it first')
    const row = read as { filed_at: string | null; voided_at: string | null; fields: unknown } | null
    if (!row || !releaseCorrectable(row)) throw new Error(RELEASE_OF_RECORD_WORDS.releaseGone)
    await withSupabaseRetry(() => supabase.from('job_lien_filings').update({ fields: releasePaymentDatePatch(row.fields, day) } as never).eq('id', release.id), 'correct the release’s payment date')
    showToast(RELEASE_OF_RECORD_WORDS.paperCorrected, 'success')
    onChanged()
  }
  /**
   * Mark a saved release as out for the notary (v2.9224, finding 815), as the day's run does when it prints one. The
   * tab's own print and download left no mark, so the run offered the same release to print again. The row is read
   * fresh and the mark goes over its facts as they stand. A release already marked, recorded or voided is left alone.
   * A release whose paper changed after its print is marked again (v2.9238), so the row keeps the paper last printed.
   */
  const releasePrintStands = (fields: unknown) => Boolean(releaseFacts(fields).printed) && releasePaperChangedSincePrint(fields).length === 0
  const markReleaseOut = async () => {
    const release = releaseTarget?.release
    if (!release || !authUser?.id || release.filed_at || releasePrintStands(release.fields)) return
    try {
      const read = await withSupabaseRetry(() => supabase.from('job_lien_filings').select('id, filed_at, voided_at, fields').eq('id', release.id).maybeSingle(), 'mark the release as printed: read it first')
      const row = read as { filed_at: string | null; voided_at: string | null; fields: unknown } | null
      if (!row || !releaseCorrectable(row) || releasePrintStands(row.fields)) return
      const printed = releaseByNow({ id: authUser.id, name: profileName ?? '' }, new Date().toISOString())
      await withSupabaseRetry(() => supabase.from('job_lien_filings').update({ fields: releaseFactsPatch(row.fields, { printed }) } as never).eq('id', release.id), 'mark the release as printed for the notary')
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, RELEASE_OF_RECORD_WORDS.markFailed), 'error')
    }
  }
  /**
   * Take the records' facts onto a saved release (v2.9238, the rest of finding 812): the owner, the legal description,
   * the county and the address as the records give them now. The row is read fresh, a release the county recorded or
   * one voided takes nothing, and a record that holds nothing never blanks a fact the paper has.
   */
  const [recordFactsBusy, setRecordFactsBusy] = useState(false)
  const takeRecordFacts = async () => {
    const release = releaseTarget?.release
    if (!release || recordFactsBusy) return
    setRecordFactsBusy(true)
    try {
      const read = await withSupabaseRetry(() => supabase.from('job_lien_filings').select('id, filed_at, voided_at, fields').eq('id', release.id).maybeSingle(), 'take the record’s facts: read the release first')
      const row = read as { filed_at: string | null; voided_at: string | null; fields: unknown } | null
      if (!row || !releaseCorrectable(row)) throw new Error(RELEASE_OF_RECORD_WORDS.releaseGone)
      await withSupabaseRetry(() => supabase.from('job_lien_filings').update({ fields: releaseRecordFactsPatch(row.fields, releaseRecordNow) } as never).eq('id', release.id), 'take the record’s facts onto the release')
      showToast(RELEASE_OF_RECORD_WORDS.recordTaken, 'success')
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, RELEASE_OF_RECORD_WORDS.stampFailed), 'error')
    } finally {
      setRecordFactsBusy(false)
    }
  }
  /** A corrected date before the lien was filed is asked about once: the first Keep says so, the second takes it. */
  const releaseCorrectAsked = useRef<string | null>(null)
  const checkReleaseCorrection = (draft: string): string | null => {
    const why = releasePaymentDayCheck(draft, todayYmd())
    if (why) return why
    const key = releasePaymentDayKey(releaseTarget?.affidavit.id ?? '', draft)
    const ask = releasePaymentDayAsk(draft, releaseTarget?.affidavit.filed_at, releaseCorrectAsked.current === key)
    if (!ask) return null
    releaseCorrectAsked.current = key
    return plainSentence(ask)
  }

  /** The saved-copy inputs on every record step (v2.3763): a Drive link and a line, both optional. */
  const savedCopyRow = (
    <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(160px, 2fr) minmax(110px, 1fr)', gap: '0.35rem 0.5rem', alignItems: 'center', fontSize: '0.75rem', margin: '0.45rem 0' }} data-testid="filing-saved-copy">
      <span title="Where the paper lives once you saved it — a Drive link. The record carries it, so the copy can be found from the job later.">Saved copy</span>
      <input type="text" value={docUrl} onChange={(e) => setDocUrl(e.target.value)} placeholder="Drive link (optional)" aria-label="Saved copy — link" style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'inherit' }} />
      <input type="text" value={docNote} onChange={(e) => setDocNote(e.target.value)} placeholder="note (optional)" aria-label="Saved copy — note" style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'inherit' }} />
    </div>
  )
  /**
   * A scan uploaded on a filing already recorded (punch list #366) is its saved copy at once: the file is in Drive, so
   * the link is written with no second press. A release's stamped copy goes the same way under its own note (finding
   * 821, v2.9232). The write names the two copy columns alone, so it leaves the release's other facts as they stand.
   */
  const saveFilingScan = async (f: JobLienFilingRow, url: string) => {
    const release = f.kind === 'release_of_record'
    try {
      const copy = release ? filingDocumentPayload({ url, note: LIEN_RELEASE_SCAN_NOTE }, { clear: true }) : filingDocumentPayload({ url, note: LIEN_CLERK_SCAN_NOTE }, { clear: true })
      await withSupabaseRetry(
        () => supabase.from('job_lien_filings').update(copy as never).eq('id', f.id),
        'save lien filing scan',
      )
      showToast(release ? LIEN_RELEASE_SCAN_WORDS.kept : 'Scan saved as the filing’s saved copy.', 'success')
      setDocEditId(null)
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, release ? LIEN_RELEASE_SCAN_WORDS.linkFailed : 'The scan is in the job’s Drive folder, but its link was not saved on the filing.'), 'error')
    }
  }
  /** Add or change the saved copy on a recorded filing (v2.3763) — the run's link is often typed later, once the scan is in Drive. */
  const saveFilingDocument = async (f: JobLienFilingRow) => {
    if (busy) return
    setBusy(true)
    try {
      await withSupabaseRetry(
        () => supabase.from('job_lien_filings').update(filingDocumentPayload(docEdit, { clear: true }) as never).eq('id', f.id),
        'save lien filing document link',
      )
      showToast(normalizeDocumentUrl(docEdit.url) ? 'Saved copy linked.' : 'Saved copy cleared.', 'success')
      setDocEditId(null)
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save the link.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const viewFiling = (f: JobLienFilingRow) => {
    const snap = f.fields as unknown
    // Recorded rows re-render with the delivery record their sends captured.
    const sends = Array.isArray(f.sends) ? (f.sends as { recipient?: string; method?: string; tracking?: string; sent_on?: string }[]) : []
    const snapExtras: FilingDocExtras = {
      ...docExtras,
      refItems: [`Job #${jobNumber}`, ...((f.months_covered ?? []).length > 0 ? [`Work month ${(f.months_covered ?? []).join(', ')}`] : []), demandDate(calendarYmdInAppTzFromIso(f.created_at ?? ''))],
      deliveryLines: sends.map(
        (s) => `${s.recipient === 'owner' ? 'Owner of record' : 'Original contractor'} — ${SEND_METHOD_LABELS[s.method ?? ''] ?? s.method ?? '—'}${s.tracking ? ` · ${s.tracking}` : ''}${s.sent_on ? ` · ${demandDate(s.sent_on)}` : ''}`,
      ),
    }
    let blocks: FilingDocBlock[] | null = null
    let kind: 'notice_53_056' | 'retainage_53_057' | 'affidavit' | 'release_of_record' = 'notice_53_056'
    let printOpts: FilingPrintOptions | undefined
    if (snap && typeof snap === 'object') {
      if (f.kind === 'notice_53_056') blocks = buildLienNoticeBlocks(snap as LienNoticeFields, snapExtras)
      else if (f.kind === 'retainage_53_057') {
        blocks = buildLienNoticeBlocks(snap as LienNoticeFields, snapExtras, { instrument: 'retainage_53_057' })
        kind = 'retainage_53_057'
      } else if (f.kind === 'affidavit') {
        // A sworn paper redraws as it was sworn: the mail receipts its copies carry (punch list #314) live on the row, never on the page.
        blocks = buildLienAffidavitBlocks(snap as LienAffidavitFields, { ...snapExtras, deliveryLines: undefined })
        kind = 'affidavit'
        printOpts = lienAffidavitPrintOptions(snap as LienAffidavitFields)
      } else if (f.kind === 'release_of_record') {
        blocks = buildReleaseOfRecordBlocks(snap as ReleaseOfRecordFields, snapExtras)
        kind = 'release_of_record'
      }
    }
    if (!blocks) {
      showToast('This record has no stored document snapshot.', 'error')
      return
    }
    const ok = openHtmlPreviewWindow(filingDocPrintHtml(blocks, `Lien filing — Job ${jobNumber}`, filingDocFooter(kind), printOpts))
    if (!ok) showToast('Popup blocked — allow popups to view the document.', 'error')
  }

  const voidFiling = async (f: JobLienFilingRow) => {
    try {
      // v2.7508: a row that applies a paper already on record is undone, and the notice it set aside goes back on the desk.
      if (isLienAppliedRow(f as unknown as LienAppliedRow)) {
        const { restored } = await undoLienNoticeApply({ id: f.id, job_id: f.job_id })
        showToast(restored ? 'Undone. The notice it set aside is back on the desk.' : 'Undone. The record is voided.', 'success')
        setVoidPendingId(null)
        onChanged()
        return
      }
      // v2.7892, a notice since v2.7911: the database puts the record's paper back in the same step, and the words say where it went.
      const outcome = await voidLienFiling({ id: f.id, kind: f.kind })
      showToast(lienVoidPaperWords(outcome, f.kind), lienVoidPaperStuck(outcome) ? 'error' : 'success')
      setVoidPendingId(null)
      // The release the refused void sent the person to is voided: the affidavit's line says so and its Void is lit.
      if (voidCoach?.releaseId === f.id) {
        const affidavitId = voidCoach.affidavitId
        setVoidCoach(null)
        setVoidWayBackId(affidavitId)
        landUndo.current?.()
        landUndo.current = landOnWhenThere(() => document.querySelector<HTMLElement>(filingVoidPressSelector(affidavitId)))
      }
      if (voidWayBackId === f.id) setVoidWayBackId(null)
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not void the record.'), 'error')
    }
  }

  /**
   * **Void** on a filing's line (finding 816, v2.9260). An affidavit with a live release is not voided: a window
   * refuses it and its blue press leads to the release (`lienVoidRefusal.ts`). A release the county recorded asks
   * in a confirm window first. Every other record turns its press into **Confirm void**, as before.
   */
  const pressVoid = async (f: JobLienFilingRow) => {
    const refusal = affidavitVoidRefusal(f, live)
    if (refusal) {
      if (!(await confirmDialog(affidavitVoidRefusalWindow(refusal, demandDate)))) return
      if (refusal.kind === 'saved') {
        setVoidWayBackId(null)
        setVoidCoach({ releaseId: refusal.releaseId, affidavitId: f.id })
        landUndo.current?.()
        landUndo.current = landOnWhenThere(() => document.querySelector<HTMLElement>(filingVoidPressSelector(refusal.releaseId)))
      } else {
        // The county's record: the release's own paper, on this lien, with the stamp lit. Nothing is voided.
        setReleaseTargetId(f.id)
        onGoToRelease?.(f.id)
      }
      return
    }
    if (releaseVoidTakesWords(f)) {
      if (await confirmDialog(recordedReleaseVoidWindow(f, demandDate))) await voidFiling(f)
      return
    }
    setVoidPendingId(f.id)
  }

  // ---------- render helpers ----------

  const kindLabel = (k: string) =>
    k === 'notice_53_056' ? '§ 53.056 notice' : k === 'retainage_53_057' ? '§ 53.057 retainage notice' : k === 'affidavit' ? 'Lien affidavit' : 'Release of record'

  /**
   * A photo of the copy's certified receipt (v2.7557), what the notice's help sheet asks for: saved to the job's folder
   * the moment it is taken, and the number read off its barcode fills the box. A copy sent by email has no receipt.
   */
  const noticeReceiptPhoto = (of: 'owner' | 'original_contractor', draft: SendDraft, update: SendSetter, compact: boolean) =>
    draft.method === 'email' ? null : (
      <LienReceiptPhotoPress
        jobId={job.id}
        jobNumber={jobNumber}
        of={of}
        paper="notice"
        day={draft.sentOn}
        url={draft.receiptUrl}
        compact={compact}
        onSaved={(url) => update((d) => ({ ...d, receiptUrl: url }))}
        onTakeOff={() => update((d) => ({ ...d, receiptUrl: '' }))}
        onRead={(tracking) => update((d) => ({ ...d, tracking }))}
      />
    )
  const sendRow = (label: string, of: 'owner' | 'original_contractor', draft: SendDraft, update: SendSetter, knownEmail?: string) => {
    const set = (d: SendDraft) => update(() => d)
    return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'flex-end', marginBottom: '0.5rem' }}>
      <span style={{ fontSize: '0.75rem', fontWeight: 700, minWidth: '9.5rem' }}>{label}</span>
      <select value={draft.method} onChange={(e) => set({ ...draft, method: e.target.value })} aria-label={`${label} send method`} style={{ padding: '0.3rem 0.35rem', fontSize: '0.78rem' }}>
        {SEND_METHODS.map((m) => (
          <option key={m} value={m}>
            {m.replace(/_/g, ' ')}
          </option>
        ))}
      </select>
      <input type="text" value={draft.tracking} onChange={(e) => set({ ...draft, tracking: e.target.value })} placeholder="tracking #" aria-label={`${label} tracking number`} style={{ flex: '1 1 8rem', padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
      <input type="date" value={draft.sentOn} onChange={(e) => set({ ...draft, sentOn: e.target.value })} aria-label={`${label} sent on`} style={{ padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
      {noticeReceiptPhoto(of, draft, update, true)}
      {draft.method === 'email' ? (
        <span style={{ fontSize: '0.7rem', color: knownEmail ? 'var(--text-muted)' : 'var(--text-red-700)', flexBasis: '100%' }}>
          {knownEmail ? `sends the notice PDF to ${knownEmail} on Record` : 'no email on file for this recipient'}
        </span>
      ) : null}
    </div>
  )
  }

  // Punch list #443. Row 2: a dev's list of a test job's voided records of every kind, with Put back. Row 1: a dev's
  // list of the job's voided by-hand notice records, with Delete, and on a test job the Activity lines of records
  // deleted before, with Clear. Both draw nothing for anyone else.
  const voidedBoxes = (
    <>
      <LienVoidedRecords role={authRole} filings={filings} job={job} onChanged={onChanged} />
      <LienVoidedByHandRecords role={authRole} filings={filings} job={job} jobId={job.id} onChanged={onChanged} />
    </>
  )

  const historyBox = live.length > 0 && (
    <div style={{ margin: '0 0 0.9rem', padding: '0.5rem 0.6rem', borderRadius: 8, background: 'var(--bg-subtle)', border: '1px solid var(--border-strong)' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.35rem' }}>Filings on this job</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        {live.map((f) => (
          <div key={f.id} data-lien-filing-row={f.id} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.3rem 0.45rem', fontSize: '0.72rem' }}>
            <span style={{ fontWeight: 700 }}>{kindLabel(f.kind)}</span>
            <span style={{ color: 'var(--text-muted)' }}>
              {f.kind === 'notice_53_056' && (f.months_covered ?? []).length > 0 ? `covers ${(f.months_covered ?? []).join(', ')} · ` : ''}
              {f.kind === 'affidavit' && f.filed_at ? `filed ${demandDate(f.filed_at)} · #${f.recording_number || '—'} · ${f.served_at ? `served ${demandDate(f.served_at)}` : `serve by ${demandDate(f.serve_due ?? '')}`}` : ''}
              {f.kind === 'notice_53_056' || f.kind === 'retainage_53_057' ? <MoneyText text={demandMoney(String(f.amount ?? ''))} /> : ''}
            </span>
            {/* A release names its lien, its day and where it stands (finding 816, v2.9255): two on one job are told apart, and one whose lien is voided says so. */}
            {f.kind === 'release_of_record' ? (
              <span style={{ color: 'var(--text-muted)' }} data-lien-release-line={f.id}>
                {releaseLineWords({ fields: f.fields, created_at: f.created_at ?? '', filed_at: f.filed_at }, filings, demandDate)}
              </span>
            ) : null}
            {isLienAppliedRow(f as unknown as LienAppliedRow) ? (
              <span style={{ color: 'var(--text-muted)' }} data-lien-applied-row title={(f as unknown as LienAppliedRow).applied_reason || undefined}>
                {lienAppliedRowWords(f as unknown as LienAppliedRow, calendarYmdInAppTzFromIso(f.created_at ?? ''))}
                {(f as unknown as LienAppliedRow).applied_reason ? ` · “${(f as unknown as LienAppliedRow).applied_reason}”` : ''}
              </span>
            ) : null}
            {(() => {
              const doc = f as unknown as LienFilingDocument
              const url = normalizeDocumentUrl(doc.document_url)
              const words = documentLinkWords(doc)
              if (docEditId === f.id) {
                return (
                  <span style={{ flexBasis: '100%', display: 'grid', gridTemplateColumns: 'minmax(160px, 2fr) minmax(100px, 1fr) auto auto', gap: '0.35rem', alignItems: 'center' }} data-testid="filing-document-edit">
                    <input type="text" value={docEdit.url} onChange={(e) => setDocEdit((d) => ({ ...d, url: e.target.value }))} placeholder="Drive link" aria-label="Saved copy — link" style={{ padding: '0.25rem 0.4rem', fontSize: '0.72rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'inherit' }} />
                    <input type="text" value={docEdit.note} onChange={(e) => setDocEdit((d) => ({ ...d, note: e.target.value }))} placeholder="note" aria-label="Saved copy — note" style={{ padding: '0.25rem 0.4rem', fontSize: '0.72rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'inherit' }} />
                    <button type="button" onClick={() => void saveFilingDocument(f)} disabled={busy} style={{ background: 'none', border: 'none', color: 'var(--text-link)', fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: '0.72rem' }}>Save</button>
                    <button type="button" onClick={() => setDocEditId(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0, fontSize: '0.72rem' }}>Cancel</button>
                    {/* A filed affidavit's scan from this computer (punch list #366), in place of a link typed by hand. */}
                    {f.kind === 'affidavit' && f.filed_at ? (
                      <span style={{ gridColumn: '1 / -1' }}>
                        <LienFiledScanPress jobId={job.id} jobNumber={jobNumber} day={f.filed_at} url="" compact onSaved={(url) => void saveFilingScan(f, url)} />
                      </span>
                    ) : null}
                    {/* A release's stamped copy from this computer too (finding 821, v2.9232): the stamp box sends the office to this line. */}
                    {f.kind === 'release_of_record' ? (
                      <span style={{ gridColumn: '1 / -1' }}>
                        <LienFiledScanPress paper="release" jobId={job.id} jobNumber={jobNumber} day={f.filed_at ?? ''} url="" compact onSaved={(url) => void saveFilingScan(f, url)} />
                      </span>
                    ) : null}
                  </span>
                )
              }
              return (
                <span style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }} data-testid="filing-document">
                  {!url && words ? <span style={{ color: 'var(--text-muted)' }}>{words}</span> : null}
                  {/* A paper with no What went out block keeps its saved copy's link here (finding 906, v2.9407): a release's stamped scan had no link anywhere. */}
                  {url && !lienFilingHasMailProof(f.kind) ? (
                    <a href={url} target="_blank" rel="noreferrer" data-testid="filing-document-link" style={{ color: 'var(--text-link)', fontWeight: 600 }}>
                      {words}
                    </a>
                  ) : null}
                  <button type="button" onClick={() => { setDocEditId(f.id); setDocEdit({ url: doc.document_url ?? '', note: doc.document_note ?? '' }) }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0, fontSize: '0.72rem', textDecoration: 'underline dotted' }}>
                    {url ? 'change the saved copy' : words ? 'change' : 'link the saved copy'}
                  </button>
                </span>
              )
            })()}
            {trackingUnread && Array.isArray(f.sends) && f.sends.length > 0 && <span>Could not compare tracking across jobs. Check receipts before relying on the numbers.</span>}
            {conflicts.some(c => c.filing_id === f.id) && <strong role="alert">{TRACKING_CONFLICT}</strong>}
            {(f.kind === 'notice_53_056' || f.kind === 'retainage_53_057') && (sendsTrackingOwed(f.sends).length || conflicts.some(c => c.filing_id === f.id)) ? <LienTrackingOwedEditor filing={f} conflicts={conflicts.filter(c => c.filing_id === f.id).map(c => c.recipient)} onSaved={onChanged} compact /> : null}
            {/* The door to a served affidavit's mail numbers (punch list #314). The numbers and receipts themselves show in What went out, under the row. */}
            {f.kind === 'affidavit' && f.filed_at ? (
              <span data-lien-service-proof style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.6rem', alignItems: 'center', color: 'var(--text-muted)' }}>
                {f.served_at && activeTab === 'affidavit' && filedAffidavit?.id === f.id && recordStep !== 'affidavit_service' ? (
                  <button type="button" onClick={openServiceStep} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0, fontSize: '0.72rem', textDecoration: 'underline dotted' }}>
                    {serviceProofLines(f.sends).length > 0 ? LIEN_SERVICE_PROOF_WORDS.change : LIEN_SERVICE_PROOF_WORDS.addLater}
                  </button>
                ) : null}
              </span>
            ) : null}
            <span style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => viewFiling(f)} style={{ background: 'none', border: 'none', color: 'var(--text-link)', fontWeight: 600, cursor: 'pointer', padding: 0, fontSize: '0.72rem' }}>
                View
              </button>
              {voidPendingId === f.id ? (
                <button type="button" data-lien-filing-void onClick={() => void voidFiling(f)} style={{ background: 'none', border: 'none', color: 'var(--text-red-700)', fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: '0.72rem', minHeight: isMobile ? 44 : 24 }}>
                  {isLienAppliedRow(f as unknown as LienAppliedRow) ? 'Confirm undo' : 'Confirm void'}
                </button>
              ) : (
                <button type="button" data-lien-filing-void onClick={() => void pressVoid(f)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0, fontSize: '0.72rem', minHeight: isMobile ? 44 : 24 }}>
                  {isLienAppliedRow(f as unknown as LienAppliedRow) ? 'Undo' : 'Void'}
                </button>
              )}
            </span>
            {/* The refused void's way (finding 816): what to press on the release's line, then the way back on the affidavit's. */}
            {voidCoach?.releaseId === f.id ? (
              <div data-lien-void-coach role="status" style={{ flexBasis: '100%', color: 'var(--text-amber-800)', fontWeight: 600 }}>
                {VOID_REFUSAL_WORDS.pressVoidHere}
              </div>
            ) : null}
            {voidWayBackId === f.id ? (
              <div data-lien-void-way-back role="status" style={{ flexBasis: '100%', color: 'var(--text-amber-800)', fontWeight: 600 }}>
                {VOID_REFUSAL_WORDS.wayBack}
              </div>
            ) : null}
            {/* What went out (`lienMailProof.ts`): every mailed file with its own link, each envelope's number and receipt, and the receipt press. */}
            <div style={{ flexBasis: '100%', minWidth: 0 }}>
              <LienFilingMailProof
                filing={f}
                item={jobCopies[f.id] ?? null}
                jobId={job.id}
                jobNumber={jobNumber}
                hasContractor={f.kind === 'affidavit' ? lienServeHasContractor({ isSub, filing: f }) : undefined}
                isMobile={isMobile}
                canEdit
                userId={authUser?.id ?? null}
                todayYmd={todayYmd()}
                onChanged={onChanged}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )

  const preview = currentDoc && (
    <div data-theme="light" style={{ flex: '1 1 20rem', minWidth: '18rem', padding: '1.1rem', background: 'var(--bg-subtle)', borderLeft: '1px solid var(--border)' }}>
      <div
        style={{ background: 'var(--surface)', color: 'var(--text-base)', border: '1px solid var(--border)', borderRadius: 4, padding: '1.1rem 1.25rem', fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '0.75rem', lineHeight: 1.65, boxShadow: '0 4px 14px rgba(0,0,0,0.08)' }}
        // Rendered from the same block walker as print/PDF — no user HTML.
        dangerouslySetInnerHTML={{ __html: filingDocHtml(currentDoc.blocks) }}
      />
    </div>
  )

  // ---------- tab bodies ----------

  // ---------- a phone's record sheets (v2.4422) ----------
  // The same state and the same writes as the boxes a computer draws; only the layout differs.
  const jobLine = `${(job.job_name ?? '').trim() || 'Job'} · ${jobNumber}`
  const sheetSend = (label: string, of: 'owner' | 'original_contractor', draft: SendDraft, update: SendSetter, knownEmail?: string) => {
    const set = (d: SendDraft) => update(() => d)
    return (
    <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem 0.75rem 0.75rem', margin: 0, minWidth: 0, display: 'grid', gap: '0.6rem' }}>
      <legend style={{ fontSize: '0.8125rem', fontWeight: 700, padding: '0 0.3rem' }}>{label}</legend>
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>How it went</span>
        <select value={draft.method} onChange={(e) => set({ ...draft, method: e.target.value })} aria-label={`${label} send method`} style={recordSheetField}>
          {SEND_METHODS.map((m) => (
            <option key={m} value={m}>
              {m.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </label>
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>Tracking number</span>
        <input type="text" value={draft.tracking} onChange={(e) => set({ ...draft, tracking: e.target.value })} placeholder="tracking #" aria-label={`${label} tracking number`} autoComplete="off" style={recordSheetField} />
      </label>
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>Sent on</span>
        <input type="date" value={draft.sentOn} onChange={(e) => set({ ...draft, sentOn: e.target.value })} aria-label={`${label} sent on`} style={recordSheetField} />
      </label>
      {noticeReceiptPhoto(of, draft, update, false)}
      {draft.method === 'email' ? (
        <span style={{ fontSize: '0.75rem', color: knownEmail ? 'var(--text-muted)' : 'var(--text-red-700)' }}>
          {knownEmail ? `sends the notice PDF to ${knownEmail} on Record` : 'no email on file for this recipient'}
        </span>
      ) : null}
    </fieldset>
  )
  }
  /** A photo of the clerk's stamped page fills the filing's saved copy (punch list #314): the link, and a note that says what it is. */
  const clerkPagePhoto = (compact: boolean) => (
    <span data-lien-clerk-copy style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 0.75rem', alignItems: 'center' }}>
      <LienReceiptPhotoPress
        jobId={job.id}
        jobNumber={jobNumber}
        of="clerk"
        day={filingDate}
        url={docNote.trim() === LIEN_CLERK_PAGE_NOTE ? docUrl : ''}
        compact={compact}
        onSaved={(url) => {
          setDocUrl(url)
          setDocNote(LIEN_CLERK_PAGE_NOTE)
        }}
      />
      {/* The scanned PDF from this computer (punch list #366): the same saved copy, with a note that says it is the scan. */}
      <LienFiledScanPress
        jobId={job.id}
        jobNumber={jobNumber}
        day={filingDate}
        url={docNote.trim() === LIEN_CLERK_SCAN_NOTE ? docUrl : ''}
        compact={compact}
        onSaved={(url) => {
          setDocUrl(url)
          setDocNote(LIEN_CLERK_SCAN_NOTE)
        }}
      />
      {/* Several liens scanned at once go in on the Lien desk (punch list #366). A new tab, so this form keeps what is typed. */}
      <a href={lienDeskHref({ scans: true })} target="_blank" rel="noreferrer" data-lien-scans-door style={{ flexBasis: '100%', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-link)' }}>
        {LIEN_SCANS_DOOR_FROM_FILING}
      </a>
    </span>
  )
  const sheetSavedCopy = (
    <div data-testid="filing-saved-copy" style={{ display: 'grid', gap: '0.5rem' }}>
      <span style={{ ...recordSheetLabel, marginBottom: 0 }}>
        Saved copy <span style={{ fontWeight: 400, fontSize: '0.75rem', color: 'var(--text-muted)' }}>where the paper lives, once you saved it</span>
      </span>
      <input type="text" value={docUrl} onChange={(e) => setDocUrl(e.target.value)} placeholder="Drive link (optional)" aria-label="Saved copy — link" autoComplete="off" style={recordSheetField} />
      <input type="text" value={docNote} onChange={(e) => setDocNote(e.target.value)} placeholder="note (optional)" aria-label="Saved copy — note" autoComplete="off" style={recordSheetField} />
    </div>
  )
  /** The press that saves the service step: the day the first time, the receipts once the day is on record. */
  const serviceActionLabel = filedAffidavit?.served_at ? 'Save the mail receipts' : LIEN_SERVE_FORM_WORDS.save
  /** One mailed copy on the phone's service sheet (punch list #314): its certified mail number and a photo of its receipt. */
  const sheetServiceCopy = (label: string, of: 'owner' | 'original_contractor', draft: ServiceCopyDraft, set: (d: ServiceCopyDraft) => void) => (
    <fieldset data-lien-service-copy={of} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem 0.75rem 0.75rem', margin: 0, minWidth: 0, display: 'grid', gap: '0.6rem' }}>
      <legend style={{ fontSize: '0.8125rem', fontWeight: 700, padding: '0 0.3rem' }}>{label}</legend>
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>{LIEN_SERVICE_PROOF_WORDS.number}</span>
        <input type="text" inputMode="numeric" value={draft.tracking} onChange={(e) => set({ ...draft, tracking: e.target.value })} placeholder={LIEN_SERVICE_PROOF_WORDS.numberPlaceholder} aria-label={`${label}, certified mail number`} autoComplete="off" style={recordSheetField} />
      </label>
      <LienReceiptPhotoPress jobId={job.id} jobNumber={jobNumber} of={of} day={serviceDate} url={draft.receiptUrl} onSaved={(url) => setServiceReceipt(of, draft, set, url)} onTakeOff={() => setServiceReceipt(of, draft, set, '')} />
    </fieldset>
  )
  const recordSheet = !isMobile ? null : activeTab === 'notice' && isSub && recordStep === 'notice_sends' ? (
    <LienRecordSheet
      kind="notice_sends"
      title="Record the sends"
      headline={`§ 53.056 notice · ${demandMoney(noticeFields.claimAmount)}`}
      lines={[jobLine, 'The statute names both recipients.']}
      action={{ label: 'Record both sends', busyLabel: 'Saving…', busy, onClick: () => void recordNoticeSends(), fill: '#b45309' }}
      onBack={() => setRecordStep(null)}
      onClose={onClose}
    >
      {sheetSend('Owner', 'owner', ownerSend, setOwnerSend, ownerEmail)}
      {sheetSend('Original contractor', 'original_contractor', ocSend, setOcSend, originalContractorEmail)}
      {sheetSavedCopy}
    </LienRecordSheet>
  ) : activeTab === 'affidavit' && recordStep === 'affidavit_filing' ? (
    <LienRecordSheet
      kind="affidavit_filing"
      title="Record the filing"
      headline={`Lien affidavit · ${demandMoney(affidavitFields.unpaidAmount)} unpaid`}
      lines={[jobLine, affidavitReady ? 'Record it after the County Clerk stamps it.' : 'Filed without this tab: record the date and number the County Clerk stamped.']}
      note="Serve-by stamps automatically: 5th calendar day after filing (§ 53.055), weekend-rolled."
      action={{ label: 'Record filing', busyLabel: 'Saving…', busy, onClick: () => void recordAffidavitFiling(), fill: '#8C1D2F' }}
      onBack={() => setRecordStep(null)}
      onClose={onClose}
    >
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>County</span>
        <input type="text" value={filingCounty} onChange={(e) => setFilingCounty(e.target.value)} style={recordSheetField} />
      </label>
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>Recording #</span>
        <input type="text" value={filingNumber} onChange={(e) => setFilingNumber(e.target.value)} placeholder="2026-…" autoComplete="off" style={recordSheetField} />
      </label>
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>Filed on</span>
        <input type="date" value={filingDate} onChange={(e) => setFilingDate(e.target.value)} style={recordSheetField} />
      </label>
      {sheetSavedCopy}
      {clerkPagePhoto(false)}
    </LienRecordSheet>
  ) : activeTab === 'affidavit' && recordStep === 'affidavit_service' && filedAffidavit ? (
    <LienRecordSheet
      kind="affidavit_service"
      title={LIEN_SERVE_FORM_WORDS.title}
      headline="Lien affidavit · the filed copy"
      lines={[jobLine, `Service is due ${demandDate(filedAffidavit.serve_due ?? '')}.`]}
      action={{ label: serviceActionLabel, busyLabel: 'Saving…', busy, onClick: () => void recordService(), fill: '#8C1D2F' }}
      onBack={() => setRecordStep(null)}
      onClose={onClose}
    >
      <label style={{ display: 'block' }}>
        <span style={recordSheetLabel}>{LIEN_SERVE_FORM_WORDS.day}</span>
        <input type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} style={recordSheetField} />
      </label>
      {sheetServiceCopy(LIEN_SERVICE_PROOF_WORDS.ownerCopy, 'owner', ownerProof, setOwnerProof)}
      {isSub ? sheetServiceCopy(LIEN_SERVICE_PROOF_WORDS.contractorCopy, 'original_contractor', ocProof, setOcProof) : null}
      <span data-lien-service-hint style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        {LIEN_SERVICE_PROOF_WORDS.hint} {LIEN_SERVICE_PROOF_WORDS.where}
      </span>
    </LienRecordSheet>
  ) : null

  if (activeTab === 'notice') {
    return (
      <>
      {recordSheet}
      <div style={{ display: 'flex', flexDirection: 'column', overflowY: 'auto', flex: 1 }}>
        {headSlotRef ? <div ref={headSlotRef} data-lien-window-head-slot style={{ display: 'contents' }} /> : null}
        <div data-lien-window-paper-columns style={{ display: 'flex', flexWrap: 'wrap', flex: '1 0 auto' }}>
        <div style={{ flex: '1 1 20rem', minWidth: '18rem', padding: '1rem 1.25rem' }}>
          {historyBox}
          {voidedBoxes}
          {!isSub ? (
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              No monthly notice required — this job has no GC on file, so you contracted with the owner (original
              contractor). The affidavit window still applies; see the Lien affidavit tab.
            </p>
          ) : (
            <>
              <div style={{ border: '1px solid var(--border-blue)', background: 'var(--bg-blue-tint)', borderRadius: 8, padding: '0.5rem 0.7rem', fontSize: '0.75rem', marginBottom: '0.8rem' }}>
                <b>Role: subcontractor</b> — GC {originalContractorName || '—'}. Unpaid months need this notice by the
                15th of the {property.propertyKind === 'non_residential' ? '3rd' : '2nd'} month after the work{property.propertyKind ? '' : ' (kind not set, so the residential date)'}
                {clock.noticeDeadline ? ` — ${clock.workMonth} is due ${demandDate(clock.noticeDeadline)}` : ''}.
              </div>
              <div style={{ fontSize: '0.8125rem', marginBottom: '0.6rem' }}>
                <b>Claim amount:</b> <MoneyText text={demandMoney(noticeFields.claimAmount)} /> (what the sent bills still owe{claim.claimed.corrected ? ', with the claim set by hand' : ''})
                {claimNoteLines}

                <b>Owner of record:</b> {ownerName || '—'} {property.owner.mailingAddress ? `· ${property.owner.mailingAddress}` : '· mailing address missing'}
                <br />
                <b>Original contractor:</b> {originalContractorName || '—'}
              </div>
              {invoiceDocs.length > 0 ? (
                <label data-notice-enclose-invoice style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', fontSize: '0.8125rem', marginBottom: '0.6rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={encloseInvoice} onChange={(e) => setEncloseInvoice(e.target.checked)} style={{ marginTop: '0.2rem' }} />
                  <span>
                    Enclose the {invoiceDocs.length === 1 ? 'invoice' : `${invoiceDocs.length} invoices`} — {invoiceDocs.map((d) => d.title).join(', ')}
                    <span style={{ display: 'block', fontSize: '0.6875rem', color: 'var(--text-muted)' }}>§ 53.056(a-3) lets the notice include an invoice or billing statement; it prints after the notice and rides the emailed PDF, stamped INVOICE.</span>
                  </span>
                </label>
              ) : null}
              {deskPrintNote ? (
                <div data-lien-window-desk-note={deskNoticeState} role="note" style={{ border: '1px solid var(--border-amber)', background: 'var(--bg-amber-tint)', borderRadius: 8, padding: '0.5rem 0.7rem', fontSize: '0.8125rem', marginBottom: '0.6rem' }}>
                  <b>{deskPrintNote.lead}</b> {deskPrintNote.words}
                  {onOpenDeskNotice ? (
                    <>
                      {' '}
                      <button type="button" onClick={onOpenDeskNotice} data-lien-window-desk-note-press style={{ font: 'inherit', fontWeight: 600, padding: 0, border: 'none', background: 'none', color: 'var(--text-link)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        {deskPrintNote.press}
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}
              {recordStep === 'notice_sends' && !isMobile ? (
                <div data-lien-record-box="notice_sends" style={{ border: '1px solid var(--border-strong)', borderRadius: 8, padding: '0.6rem 0.7rem', background: 'var(--bg-amber-tint)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.45rem' }}>Record the sends — the statute names both recipients</div>
                  {sendRow('Owner', 'owner', ownerSend, setOwnerSend, ownerEmail)}
                  {sendRow('Original contractor', 'original_contractor', ocSend, setOcSend, originalContractorEmail)}
                  {savedCopyRow}
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                    <button type="button" onClick={() => setRecordStep(null)} style={{ padding: '0.35rem 0.8rem', fontSize: '0.78rem', background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}>
                      Back
                    </button>
                    <button type="button" onClick={() => void recordNoticeSends()} disabled={busy} style={{ padding: '0.35rem 0.9rem', fontSize: '0.78rem', background: '#b45309', color: 'white', border: 'none', borderRadius: 4, cursor: busy ? 'wait' : 'pointer', fontWeight: 600 }}>
                      {busy ? 'Saving…' : 'Record both sends'}
                    </button>
                  </div>
                </div>
              ) : recordStep === 'notice_by_hand' ? (
                <LienNoticeByHandPane
                  job={{ id: job.id, label: `${jobNumber} · ${(job.job_name ?? '').trim() || (job.job_address ?? '').trim()}`, jobAddress: job.job_address ?? null, customerAddressId: job.customer_address_id ?? null, amount: claimedAmount, itemId: null }}
                  fields={noticeFields}
                  appClaim={claimedAmount}
                  appClaimIsTimely={false}
                  defaultMonths={noticeMonths && noticeMonths.length > 0 ? noticeMonths : clock.workMonth ? [clock.workMonth] : []}
                  todayYmd={todayYmd()}
                  userId={authUser?.id ?? null}
                  onClose={() => setRecordStep(null)}
                  onRecorded={() => {
                    setRecordStep(null)
                    onChanged()
                  }}
                  layout={isMobile ? 'sheet' : 'box'}
                  onCloseWindow={onClose}
                />
              ) : (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {/* The notice prints a set for each envelope behind its divider (the owner, 2026-11-16): the press says how many. */}
                  <button
                    type="button"
                    onClick={() => printNoticeEnvelopes()}
                    disabled={oneOffPlan.press.dead}
                    data-testid="notice-print-envelopes"
                    style={{ padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: oneOffPlan.press.dead ? DEAD_PRESS_FILL : 'var(--surface)', border: oneOffPlan.press.dead ? '1px solid var(--border-strong)' : '1px solid #2563eb', color: oneOffPlan.press.dead ? DEAD_PRESS_TEXT : 'var(--text-link)', borderRadius: 4, cursor: oneOffPlan.press.dead ? 'not-allowed' : 'pointer', fontWeight: 600 }}
                  >
                    {oneOffPlan.press.button}
                  </button>
                  <button type="button" onClick={() => void downloadPdf()} disabled={pdfBusy} style={{ padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: 'var(--surface)', border: '1px solid #2563eb', color: 'var(--text-link)', borderRadius: 4, cursor: pdfBusy ? 'wait' : 'pointer' }}>
                    {pdfBusy ? 'Building…' : 'Download PDF'}
                  </button>
                  <button type="button" onClick={() => setRecordStep('notice_sends')} style={{ padding: '0.45rem 1rem', fontSize: '0.8125rem', background: '#b45309', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
                    Save &amp; record sends…
                  </button>
                  <button type="button" onClick={() => setRecordStep('notice_by_hand')} style={{ padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text-700)', borderRadius: 4, cursor: 'pointer' }} title="The paper was printed here and already went out by hand — record when, how, what it claimed, and which jobs at the property it covered" data-testid="notice-by-hand-door">
                    Already sent — record it…
                  </button>
                  <div data-lien-notice-print-words style={{ flexBasis: '100%', display: 'grid', gap: '0.25rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {oneOffPlan.press.foot ? <span>{oneOffPlan.press.foot}</span> : null}
                    {oneOffPlan.held.map((h) => (
                      <span key={h.env.key} style={{ color: 'var(--text-red-700)' }}>
                        {h.env.label}: {h.why}
                      </span>
                    ))}
                    {oneOffPlan.bundles.length > 0 ? <span>{LIEN_ONE_OFF_INK_WORDS}</span> : null}
                    {oneOffPlan.reprints.length > 0 ? (
                      <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.9rem' }}>
                        {oneOffPlan.reprints.map((r) => (
                          <button key={r.n} type="button" onClick={() => printNoticeEnvelopes(r.n)} data-testid={`notice-reprint-${r.n}`} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-link)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}>
                            {r.label} ›
                          </button>
                        ))}
                      </span>
                    ) : null}
                  </div>
                  {/* The help sheet (punch list #314): the same choice as the affidavit's, kept on this computer. */}
                  <label data-lien-window-help-sheet="notice" style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexBasis: '100%', fontSize: '0.75rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={helpSheetOn} onChange={(e) => setHelpSheetOn(e.target.checked)} />
                    {LIEN_HELP_SHEET_BOX}
                  </label>
                </div>
              )}
            </>
          )}
        </div>
        {isSub ? preview : null}
        </div>
      </div>
      </>
    )
  }

  if (activeTab === 'affidavit') {
    // The filing's record box on a computer (v2.4835): drawn once, offered behind the gate as Record filing… and in front of it as
    // Already filed — record it…, since a lien counsel or the office filed by hand is on record whether or not the app could draw the paper.
    const filingRecordBox = (
      <div data-lien-record-box="affidavit_filing" style={{ border: '1px solid var(--border-strong)', borderRadius: 8, padding: '0.6rem 0.7rem', background: 'var(--bg-amber-tint)' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.45rem' }}>Record the filing (after the County Clerk stamps it)</div>
        {savedCopyRow}
        <div style={{ margin: '0 0 0.45rem' }}>{clerkPagePhoto(true)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'flex-end' }}>
          <label style={{ fontSize: '0.75rem' }}>
            County
            <input type="text" value={filingCounty} onChange={(e) => setFilingCounty(e.target.value)} style={{ display: 'block', padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
          </label>
          <label style={{ fontSize: '0.75rem' }}>
            Recording #
            <input type="text" value={filingNumber} onChange={(e) => setFilingNumber(e.target.value)} placeholder="2026-…" style={{ display: 'block', padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
          </label>
          <label style={{ fontSize: '0.75rem' }}>
            Filed on
            <input type="date" value={filingDate} onChange={(e) => setFilingDate(e.target.value)} style={{ display: 'block', padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
          </label>
          <button type="button" onClick={() => setRecordStep(null)} style={{ padding: '0.35rem 0.8rem', fontSize: '0.78rem', background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}>
            Back
          </button>
          <button type="button" onClick={() => void recordAffidavitFiling()} disabled={busy} style={{ padding: '0.35rem 0.9rem', fontSize: '0.78rem', background: '#8C1D2F', color: 'white', border: 'none', borderRadius: 4, cursor: busy ? 'wait' : 'pointer', fontWeight: 600 }}>
            {busy ? 'Saving…' : 'Record filing'}
          </button>
        </div>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          Serve-by stamps automatically: 5th calendar day after filing (§ 53.055), weekend-rolled.
        </div>
      </div>
    )
    // The service's record box on a computer: the day, then each mailed copy's certified mail number and a photo of its receipt
    // (punch list #314). Drawn once, offered behind the gate and in front of it, since a paper on file is served whether or not a hold has closed since.
    const serviceCopyRow = (label: string, of: 'owner' | 'original_contractor', draft: ServiceCopyDraft, set: (d: ServiceCopyDraft) => void) => (
      <div data-lien-service-copy={of} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.5rem', alignItems: 'center', fontSize: '0.75rem', margin: '0.35rem 0' }}>
        <span style={{ fontWeight: 700, minWidth: '11.5rem' }}>{label}</span>
        <input type="text" inputMode="numeric" value={draft.tracking} onChange={(e) => set({ ...draft, tracking: e.target.value })} placeholder={LIEN_SERVICE_PROOF_WORDS.number.toLowerCase()} aria-label={`${label}, certified mail number`} autoComplete="off" style={{ flex: '1 1 11rem', minWidth: 0, padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'inherit' }} />
        <LienReceiptPhotoPress jobId={job.id} jobNumber={jobNumber} of={of} day={serviceDate} url={draft.receiptUrl} compact onSaved={(url) => setServiceReceipt(of, draft, set, url)} onTakeOff={() => setServiceReceipt(of, draft, set, '')} />
      </div>
    )
    const serviceRecordBox = filedAffidavit ? (
      <div data-lien-record-box="affidavit_service" style={{ border: '1px solid var(--border-strong)', borderRadius: 8, padding: '0.6rem 0.7rem', background: 'var(--bg-amber-tint)' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.45rem' }}>
          {lienServeFormHead(demandDate(filedAffidavit.serve_due ?? ''))}
        </div>
        <label style={{ fontSize: '0.75rem', display: 'inline-block', marginBottom: '0.2rem' }}>
          {LIEN_SERVE_FORM_WORDS.day}
          <input type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} style={{ display: 'block', padding: '0.3rem 0.4rem', fontSize: '0.78rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
        </label>
        {serviceCopyRow(LIEN_SERVICE_PROOF_WORDS.ownerCopy, 'owner', ownerProof, setOwnerProof)}
        {isSub ? serviceCopyRow(LIEN_SERVICE_PROOF_WORDS.contractorCopy, 'original_contractor', ocProof, setOcProof) : null}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.45rem' }}>
          <button type="button" onClick={() => setRecordStep(null)} style={{ padding: '0.35rem 0.8rem', fontSize: '0.78rem', background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}>
            Back
          </button>
          <button type="button" onClick={() => void recordService()} disabled={busy} style={{ padding: '0.35rem 0.9rem', fontSize: '0.78rem', background: '#8C1D2F', color: 'white', border: 'none', borderRadius: 4, cursor: busy ? 'wait' : 'pointer', fontWeight: 600 }}>
            {busy ? 'Saving…' : serviceActionLabel}
          </button>
        </div>
        <div data-lien-service-hint style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          {LIEN_SERVICE_PROOF_WORDS.hint} {LIEN_SERVICE_PROOF_WORDS.where}
        </div>
      </div>
    ) : null
    return (
      <>
      {recordSheet}
      <div style={{ display: 'flex', flexDirection: 'column', overflowY: 'auto', flex: 1 }}>
        {headSlotRef ? <div ref={headSlotRef} data-lien-window-head-slot style={{ display: 'contents' }} /> : null}
        <div data-lien-window-paper-columns style={{ display: 'flex', flexWrap: 'wrap', flex: '1 0 auto' }}>
        <div style={{ flex: '1 1 20rem', minWidth: '18rem', padding: '1rem 1.25rem' }}>
          {historyBox}
          {voidedBoxes}
          {!filedAffidavit && <LienPaperReview jobId={job.id} fields={affidavitFields} months={swornMonths} propertyKind={property.propertyKind ?? ''} today={todayYmd()} />}
          <div style={{ border: '1px solid var(--border-strong)', background: 'var(--bg-amber-tint)', borderRadius: 8, padding: '0.55rem 0.7rem', marginBottom: '0.8rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, marginBottom: '0.35rem' }}>{filedAffidavit ? 'On record' : 'Before this affidavit can be generated'}</div>
            {affidavitGates.map((g, i) => (
              <div key={i} data-lien-affidavit-check={g.ok ? 'met' : 'unmet'} style={{ fontSize: '0.75rem', margin: '0.15rem 0', color: g.ok ? 'var(--text-green-700)' : 'var(--text-amber-700)', fontWeight: g.ok ? 500 : 700 }}>
                {g.ok ? '✓' : '✗'} {g.label}
              </div>
            ))}
            {monthMatchWarning ? <div style={{ fontSize: '0.72rem', color: 'var(--text-amber-700)', marginTop: '0.3rem' }}>⚠ {monthMatchWarning}</div> : null}
            {standInFlag ? <div data-lien-window-month-stand-in style={{ fontSize: '0.72rem', color: 'var(--text-amber-700)', marginTop: '0.3rem' }}>⚠ {standInFlag}</div> : null}
            {/* The stand-in month a person confirmed (v2.7280): the quiet line in the amber one's place; the Lien desk's pane sets and changes it. */}
            {monthChecked ? <div data-lien-window-month-checked style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>✓ {lienMonthCheckedWords(monthChecked, formatYmdMonthDay)}</div> : null}
            {/* The months set by hand (v2.7270): the paper names them in place of the record's; the Lien desk's pane sets and clears them. */}
            {monthsByHand ? <div data-lien-window-months-by-hand style={{ fontSize: '0.72rem', color: 'var(--text-amber-700)', marginTop: '0.3rem' }}>⚠ {lienAffidavitMonthsByHandWords(monthsByHand, formatYmdMonthDay)} · set on the Lien desk</div> : null}
            {/* The notice behind each sworn month (punch list #314): a flag for the attorney, never a hold. */}
            {noticeCheckLines.length > 0 ? (
              <div data-lien-window-notice-check style={{ fontSize: '0.72rem', color: 'var(--text-amber-700)', marginTop: '0.3rem', display: 'grid', gap: '0.1rem' }}>
                <strong>⚠ {LIEN_NOTICE_CHECK_LEAD}</strong>
                {noticeCheckLines.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </div>
            ) : null}
            {filedAffidavit ? <strong>Filed {filedAffidavit.filed_at} · {filedAffidavit.served_at ? "Copies mailed " + filedAffidavit.served_at : "Mail copies by " + filedAffidavit.serve_due}</strong> : clock.filingDeadline ? <div style={{ fontSize: '0.72rem', color: 'var(--text-red-700)', marginTop: '0.3rem', fontWeight: 700 }}>Filing window for {clock.workMonth} work runs through {demandDate(clock.filingDeadline)} (§ 53.052).</div> : null}
          </div>
          {affidavitReady ? (
            <>
              <div style={{ fontSize: '0.8125rem', marginBottom: '0.6rem' }}>
                {affidavitFields.form === 'short' ? (
                  <>
                    <b>The claim it swears:</b> <b><MoneyText text={demandMoney(affidavitFields.unpaidAmount)} /></b>
                  </>
                ) : (
                  <>
                    <b>Sworn amounts (¶8):</b> contract <MoneyText text={demandMoney(affidavitFields.contractAmount)} /> · paid <MoneyText text={demandMoney(affidavitFields.paidAmount)} /> · <b>unpaid <MoneyText text={demandMoney(affidavitFields.unpaidAmount)} /></b>
                  </>
                )}
                {claimNoteLines}
                {affidavitFormUnread ? (
                  <span data-lien-window-form-note="unread" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-red-700)' }}>
                    Could not read which form this affidavit was drafted on, so it shows the earlier form. Check the job on the Lien desk before you print.
                  </span>
                ) : affidavitFields.form !== 'short' ? (
                  <span data-lien-window-form-note="long" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {LIEN_AFFIDAVIT_LONG_FORM_WORDS} The Lien desk redraws it.
                  </span>
                ) : null}
              </div>
              {recordStep === 'affidavit_filing' && !isMobile ? (
                filingRecordBox
              ) : recordStep === 'affidavit_service' && filedAffidavit && !isMobile ? (
                serviceRecordBox
              ) : (
                <div data-lien-paper-actions style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {!filedAffidavit && <>
                  <button type="button" onClick={() => checkThenPrint(printDoc)} style={{ padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: 'var(--surface)', border: '1px solid #2563eb', color: 'var(--text-link)', borderRadius: 4, cursor: 'pointer' }}>
                    Print for notarization
                  </button>
                  {affidavitFields.form === 'short' ? (
                    <button type="button" data-lien-guide-copy onClick={() => checkThenPrint(printGuideCopy)} style={{ padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text-700)', borderRadius: 4, cursor: 'pointer' }}>
                      Print a guide copy
                    </button>
                  ) : null}
                  <button type="button" onClick={() => checkThenPrint(downloadPdf)} disabled={pdfBusy} style={{ padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: 'var(--surface)', border: '1px solid #2563eb', color: 'var(--text-link)', borderRadius: 4, cursor: pdfBusy ? 'wait' : 'pointer' }}>
                    {pdfBusy ? 'Building…' : 'Download PDF'}
                  </button>
                  </>}
                  {!anyAffidavit ? (
                    <button type="button" onClick={() => setRecordStep('affidavit_filing')} style={{ padding: '0.45rem 1rem', fontSize: '0.8125rem', background: '#8C1D2F', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
                      Record filing…
                    </button>
                  ) : filedAffidavit && !filedAffidavit.served_at ? (
                    <button type="button" onClick={openServiceStep} style={{ padding: '0.45rem 1rem', fontSize: '0.8125rem', background: '#8C1D2F', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
                      {LIEN_SERVE_FORM_WORDS.opener}
                    </button>
                  ) : null}
                  {/* What goes in the envelope (punch list #366): the copy § 53.055 asks for and its cover letter, printed and filed on the job. */}
                  {filedAffidavit && !filedAffidavit.served_at ? <LienServeCopiesPress filing={filedAffidavit} jobId={job.id} jobNumber={jobNumber} isSub={isSub} issuer={issuer} to={serveTo} onChanged={onChanged} onPrinted={onServePrinted} tall={isMobile} /> : null}
                  {sheetNote}
                  {/* The help sheet (punch list #314): on unless the office turns it off, and the choice is kept on this computer. */}
                  {affidavitFields.form === 'short' ? (
                    <label data-lien-window-help-sheet style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexBasis: '100%', fontSize: '0.75rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={helpSheetOn} onChange={(e) => setHelpSheetOn(e.target.checked)} />
                      {LIEN_HELP_SHEET_BOX}
                    </label>
                  ) : null}
                  {/* The notice record (punch list #322): what was mailed before this paper. A job contracted with the owner owes no notice and has no record to print. */}
                  {affidavitFields.form === 'short' && noticeRecord ? (
                    <label data-lien-window-notice-record style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexBasis: '100%', fontSize: '0.75rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={noticeRecordOn} onChange={(e) => setNoticeRecordOn(e.target.checked)} />
                      {LIEN_NOTICE_RECORD_BOX}
                    </label>
                  ) : null}
                  {affidavitFields.form === 'short' ? <LienSigningCountyBox id="lien-window-signing-county" county={signing.county} onChange={signing.setCounty} /> : null}
                </div>
              )}
            </>
          ) : recordStep === 'affidavit_filing' && !isMobile ? (
            filingRecordBox
          ) : recordStep === 'affidavit_service' && filedAffidavit && !isMobile ? (
            serviceRecordBox
          ) : (
            <>
              <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                Clear the ✗ items above. Property facts are fixed in the customer's address book. The notice is
                recorded on the § 53.056 tab.
              </p>
              {/* A lien already on file (v2.4835): the gates hold the paper the app draws, not the record of one filed by hand or by counsel. */}
              {/* A lien on file is served whatever has closed since (punch list #314): the holds stop a new paper, never the record of this one's copies, whose five days are running. */}
              {filedAffidavit && !filedAffidavit.served_at ? (
                <div style={{ marginTop: '0.7rem' }}>
                  <button type="button" onClick={openServiceStep} data-lien-held-service style={{ padding: '0.45rem 1rem', fontSize: '0.8125rem', background: '#8C1D2F', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600, ...(isMobile ? { minHeight: 44 } : {}) }}>
                    {LIEN_SERVE_FORM_WORDS.opener}
                  </button>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>{heldServiceWords(demandDate(filedAffidavit.serve_due ?? ''))}</div>
                  <div style={{ marginTop: '0.6rem' }}>
                    <LienServeCopiesPress filing={filedAffidavit} jobId={job.id} jobNumber={jobNumber} isSub={isSub} issuer={issuer} to={serveTo} onChanged={onChanged} onPrinted={onServePrinted} tall={isMobile} />
                  </div>
                </div>
              ) : null}
              {!anyAffidavit ? (
                <div style={{ marginTop: '0.7rem' }}>
                  <button type="button" onClick={() => setRecordStep('affidavit_filing')} data-lien-already-filed style={{ padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text-700)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }} title="The affidavit was filed with the County Clerk without this tab — by counsel, or printed elsewhere. Record its date and number so the clocks run from it.">
                    Already filed — record it…
                  </button>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>Filed by counsel, or on paper from elsewhere? Record the date and the number here. The serve-by day and the year to sue count from it.</div>
                </div>
              ) : null}
            </>
          )}
        </div>
        {affidavitReady && !filedAffidavit ? preview : null}
        </div>
      </div>
      </>
    )
  }

  // release_record
  const releasePhoneButton: CSSProperties = isMobile ? { minHeight: 44, padding: '0.35rem 0.5rem', lineHeight: 1.25 } : {}
  const releaseLien = releaseTarget?.affidavit ?? null
  const savedRelease = releaseTarget?.release ?? null
  const releaseInstrument = savedRelease && savedRelease.fields && typeof savedRelease.fields === 'object' && !Array.isArray(savedRelease.fields) ? String((savedRelease.fields as Record<string, unknown>).releaseInstrument ?? '') : ''
  const releasedWords = savedRelease ? releaseRecordedSentence(savedRelease) : null
  // A saved release whose check the bank sent back (#435, piece 6): do not record it, or the county's record stands.
  const releaseMoneyBack = savedRelease ? releaseMoneyBackWords({ recorded: Boolean(savedRelease.filed_at), payments: job.payments ?? [], bank: bankChecks, todayYmd: todayYmd(), mark: releaseFacts(savedRelease.fields).moneyBack, open: claim.openBalance }) : null
  // A saved release reads the hold Payoffs and the day's run keep (v2.9222, finding 814): its print was live while both held it.
  const releaseSavedHeld = savedRelease ? releaseSavedHold({ recorded: Boolean(savedRelease.filed_at), open: claim.openBalance, fields: savedRelease.fields, cameBack: Boolean(releaseMoneyBack) }) : null
  // The rest of finding 812 (v2.9238): where the records now differ from the saved paper, and whether it changed after its print.
  const releaseDrift = savedRelease && releaseCorrectable(savedRelease) ? releaseRecordDrift(savedRelease.fields, releaseRecordNow) : []
  const releaseReprint = savedRelease && releaseCorrectable(savedRelease) ? releaseReprintWords(savedRelease.fields) : null
  const releaseSavedDead: CSSProperties = releaseSavedHeld ? { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid transparent', cursor: 'default' } : {}
  // The paper's payment date, held before the print and the save (v2.9179): a saved release cannot be corrected.
  const releaseDayWhy = savedRelease ? null : releasePaymentDayCheck(releasePaymentDate, todayYmd())
  // A day before the lien was filed is asked about once, then taken (v2.9216, the owner's answer of 2026-12-02).
  const releaseDayIsKept = Boolean(releaseTarget) && releaseDayKept === releasePaymentDayKey(releaseTarget?.affidavit.id ?? '', releasePaymentDate)
  const releaseDayAsk = savedRelease || releaseDayWhy ? null : releasePaymentDayAsk(releasePaymentDate, releaseTarget?.affidavit.filed_at, releaseDayIsKept)
  const releaseDayKeptNote = !savedRelease && !releaseDayWhy && releaseDayIsKept && releasePaymentDayBeforeLien(releasePaymentDate, releaseTarget?.affidavit.filed_at)
  const releaseDead = releaseGate.hold || Boolean(releaseDayWhy) || Boolean(releaseDayAsk)
  // After the boxed prompt the print and the download wait for the save (#477, sheet 2 call 5): the override is kept only there.
  const releasePaperDead = releaseDead || releaseOverridden
  // What an override kept on the saved release, for anyone reading the lien later.
  const savedOverride = savedRelease ? readReleaseOverride(savedRelease.fields) : null
  const savedOverrideLines = savedOverride ? releaseOverrideKeptLines(savedOverride, (iso) => `${demandDate(calendarYmdInAppTzFromIso(iso))} at ${formatDenverTimeOnly(Date.parse(iso))}`, (role) => humanRoleLabel(role).toLowerCase()) : null
  // The property facts the paper would print blank, asked of a release still to save (finding 825, v2.9234).
  const releaseBlanks = savedRelease ? [] : releasePaperBlanks(releaseFields)
  const releaseBlanksWords = releasePaperBlanksWords(releaseBlanks)
  const releaseHeld: CSSProperties = releaseDead ? { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid transparent', cursor: 'default' } : {}
  const releasePaperHeld: CSSProperties = releasePaperDead ? { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid transparent', cursor: 'default' } : {}
  const releaseTone = { red: 'var(--text-red-700)', amber: 'var(--text-amber-800)', green: 'var(--text-green-700)' }[releaseGate.tone]
  const releaseOutline: CSSProperties = { padding: '0.45rem 0.9rem', fontSize: '0.8125rem', background: 'var(--surface)', border: '1px solid #2563eb', color: 'var(--text-link)', borderRadius: 4, cursor: 'pointer', ...releasePhoneButton }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', overflowY: 'auto', flex: 1 }}>
      {headSlotRef ? <div ref={headSlotRef} data-lien-window-head-slot style={{ display: 'contents' }} /> : null}
      <div data-lien-window-paper-columns style={{ display: 'flex', flexWrap: 'wrap', flex: '1 0 auto' }}>
      <div style={{ flex: '1 1 20rem', minWidth: '18rem', padding: '1rem 1.25rem' }}>
        {historyBox}
        {voidedBoxes}
        {!releaseLien ? (
          <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            No recorded lien on this job — this release becomes available once an affidavit filing is recorded.
          </p>
        ) : (
          <>
            {releaseTargetList.length > 1 ? (
              <fieldset data-lien-release-which style={{ margin: '0 0 0.7rem', padding: '0.45rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: '0.8125rem', display: 'grid', gap: '0.3rem' }}>
                <legend style={{ padding: '0 0.3rem', fontWeight: 600 }}>{RELEASE_OF_RECORD_WORDS.which}</legend>
                {releaseTargetList.map((t) => (
                  <label key={t.affidavit.id} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minHeight: isMobile ? 44 : undefined, cursor: 'pointer' }}>
                    <input type="radio" name="lien-release-which" checked={t.affidavit.id === releaseLien.id} onChange={() => setReleaseTargetId(t.affidavit.id)} />
                    <span>
                      instrument #{t.affidavit.recording_number || '—'}, filed {demandDate(t.affidavit.filed_at ?? '')}
                      {t.state === 'recorded' ? ', released' : t.state === 'made' ? ', release saved' : ''}
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : null}
            <div style={{ fontSize: '0.8125rem', marginBottom: '0.6rem' }}>
              <b>Releasing:</b> instrument #{releaseLien.recording_number || '—'} · filed {demandDate(releaseLien.filed_at ?? '')} · {countyWords(releaseLien.county || property.county)}
            </div>
            {savedRelease ? (
              <>
                <p data-lien-release-saved={savedRelease.filed_at ? 'recorded' : 'made'} style={{ margin: '0 0 0.6rem', fontSize: '0.8125rem', lineHeight: 1.45, color: releasedWords ? 'var(--text-green-700)' : undefined }}>
                  {releasedWords ? <ValueSentence text={releasedWords} /> : releaseSavedHeld ? RELEASE_OF_RECORD_WORDS.savedHeld : RELEASE_OF_RECORD_WORDS.saved}
                </p>
                {releaseMoneyBack ? (
                  <p data-lien-release-money-back role="alert" style={{ margin: '0 0 0.6rem', padding: '0.5rem 0.7rem', border: '1px solid var(--border-red)', borderRadius: 8, fontSize: '0.8125rem', lineHeight: 1.45, fontWeight: 600, color: 'var(--text-red-700)' }}>
                    <ValueSentence text={releaseMoneyBack} />
                  </p>
                ) : null}
                {/* What the office's override kept (punch list #477): who released early, when, the boxes, the reason and the note. */}
                {savedOverride && savedOverrideLines ? (
                  <div data-lien-release-override-kept role="note" style={{ margin: '0 0 0.6rem', padding: '0.5rem 0.7rem', border: '1px solid var(--border-amber)', borderRadius: 8, fontSize: '0.8125rem', lineHeight: 1.45, display: 'grid', gap: '0.15rem' }}>
                    <span>
                      <ValueSentence text={savedOverrideLines.who} />
                    </span>
                    <span>
                      Reason: <WorkedOutValue>{savedOverride.reason}</WorkedOutValue>
                    </span>
                    <span>
                      Note: <WorkedOutValue>{savedOverride.note}</WorkedOutValue>
                    </span>
                  </div>
                ) : null}
                {/* The county's stamp, as two values changed where they sit (values in place): each Keep writes at once. */}
                <div data-lien-release-stamp style={{ margin: '0 0 0.8rem', padding: '0.55rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--bg-subtle)', fontSize: '0.8125rem' }}>
                  <div style={{ fontWeight: 700, marginBottom: '0.3rem' }}>{RELEASE_OF_RECORD_WORDS.stampHead}</div>
                  <ValueLines>
                    <ValueLine label="Recorded on">
                      <ChangeableValue
                        text={savedRelease.filed_at ? demandDate(savedRelease.filed_at) : RELEASE_OF_RECORD_WORDS.notYet}
                        label={RELEASE_OF_RECORD_WORDS.dayLabel}
                        type="date"
                        value={savedRelease.filed_at ?? ''}
                        canClear
                        max={todayYmd()}
                        check={(draft) => releaseStampDayCheck(draft, releaseLien.filed_at ?? '', todayYmd())}
                        onKeep={(value) => keepReleaseStamp({ day: value })}
                      />
                    </ValueLine>
                    <ValueLine label="Instrument number">
                      <ChangeableValue text={releaseInstrument || RELEASE_OF_RECORD_WORDS.notYet} label={RELEASE_OF_RECORD_WORDS.instrumentLabel} type="text" value={releaseInstrument} canClear onKeep={(value) => keepReleaseStamp({ instrument: value })} />
                    </ValueLine>
                  </ValueLines>
                  <p style={{ margin: '0.4rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>The stamped copy is saved on the release’s line, under Filings on this job.</p>
                </div>
                {/* The paper's own date, corrected where it stands until the county records the release (v2.9219). */}
                <div data-lien-release-paper={releaseCorrectable(savedRelease) ? 'open' : 'county'} style={{ margin: '0 0 0.8rem', padding: '0.55rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, fontSize: '0.8125rem' }}>
                  <div style={{ fontWeight: 700, marginBottom: '0.3rem' }}>{RELEASE_OF_RECORD_WORDS.paperHead}</div>
                  <ValueLines>
                    <ValueLine label={RELEASE_OF_RECORD_WORDS.payDayLabel}>
                      <ChangeableValue
                        text={releaseSavedPaymentDay(savedRelease.fields) ? demandDate(releaseSavedPaymentDay(savedRelease.fields)) : RELEASE_OF_RECORD_WORDS.notYet}
                        label={RELEASE_OF_RECORD_WORDS.payDayLabel}
                        type="date"
                        value={releaseSavedPaymentDay(savedRelease.fields)}
                        max={todayYmd()}
                        check={checkReleaseCorrection}
                        locked={releaseCorrectable(savedRelease) ? undefined : { tag: RELEASE_OF_RECORD_WORDS.countyRecordTag, why: RELEASE_OF_RECORD_WORDS.countyRecord }}
                        onKeep={(value) => keepReleasePaymentDate(value)}
                      />
                    </ValueLine>
                    {/* A fact the records now give differently (v2.9238): the paper's own beside the record's, and one press takes them. */}
                    {releaseDrift.map((d) => (
                      <ValueLine key={d.key} label={RELEASE_RECORD_FACT_LABELS[d.key]}>
                        <span data-lien-release-drift={d.key}>
                          <WorkedOutValue>{d.saved || RELEASE_OF_RECORD_WORDS.recordBlank}</WorkedOutValue> · {RELEASE_OF_RECORD_WORDS.recordSays} <WorkedOutValue>{d.record}</WorkedOutValue>
                        </span>
                      </ValueLine>
                    ))}
                  </ValueLines>
                  {releaseDrift.length > 0 ? (
                    <button type="button" data-lien-release-take-record onClick={() => void takeRecordFacts()} disabled={recordFactsBusy} style={{ ...releaseOutline, marginTop: '0.45rem', padding: '0.3rem 0.8rem', cursor: recordFactsBusy ? 'wait' : 'pointer' }}>
                      {recordFactsBusy ? 'Saving…' : countedLabel('Use', releaseDrift.length, ['fact from the record', 'facts from the record'])}
                    </button>
                  ) : null}
                  {releaseReprint ? (
                    <p data-lien-release-reprint role="alert" style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', lineHeight: 1.45, fontWeight: 600, color: 'var(--text-amber-800)' }}>
                      <ValueSentence text={releaseReprint} />
                    </p>
                  ) : null}
                  <p style={{ margin: '0.4rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{releaseCorrectable(savedRelease) ? RELEASE_OF_RECORD_WORDS.paperHint : RELEASE_OF_RECORD_WORDS.countyRecord}</p>
                </div>
                <div data-lien-release-actions style={isMobile ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' } : { display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => { if (printDoc()) void markReleaseOut() }} disabled={Boolean(releaseSavedHeld)} style={{ ...releaseOutline, ...releaseSavedDead }}>
                    Print for notarization
                  </button>
                  <button type="button" onClick={() => void downloadPdf().then((went) => { if (went) void markReleaseOut() })} disabled={pdfBusy || Boolean(releaseSavedHeld)} style={{ ...releaseOutline, cursor: pdfBusy ? 'wait' : 'pointer', ...releaseSavedDead }}>
                    {pdfBusy ? 'Building…' : 'Download PDF'}
                  </button>
                </div>
                {/* Why the two presses are dead (v2.9222): the hold Payoffs' row and the day's run keep on the same release. */}
                {releaseSavedHeld ? (
                  <p data-lien-release-saved-held={releaseSavedHeld.kind} role="alert" style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', lineHeight: 1.45, fontWeight: 600, color: 'var(--text-red-700)' }}>
                    <ValueSentence text={releaseSavedHeld.why} />
                  </p>
                ) : null}
              </>
            ) : (
              <>
                {/* Money holds the release: what the bills say, and the reason that lets it go anyway. */}
                <div data-lien-release-money={releaseGate.tone} role={releaseGate.hold ? 'alert' : undefined} style={{ margin: '0 0 0.7rem', padding: '0.5rem 0.7rem', border: `1px solid ${releaseTone}`, borderRadius: 8, fontSize: '0.8125rem', lineHeight: 1.45, display: 'grid', gap: '0.4rem' }}>
                  <span style={{ color: releaseTone }}>
                    <ValueSentence text={releaseGate.say} />
                  </span>
                  {releaseAnyway == null && releaseGate.hold && releaseGate.anyway === 'offered' ? (
                    <button type="button" data-lien-release-anyway onClick={() => setReleaseAnyway('')} style={{ justifySelf: 'start', border: 'none', background: 'none', padding: 0, fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer', minHeight: isMobile ? 44 : undefined }}>
                      {RELEASE_OF_RECORD_WORDS.anyway}
                    </button>
                  ) : null}
                  {/* Money still open and nothing waiting at the bank: the office's override opens the prompt with its three boxes (#477). */}
                  {releaseGate.hold && releaseGate.anyway === 'boxed' ? (
                    <button type="button" data-lien-release-anyway="boxed" onClick={() => setReleaseOverrideOpen(true)} style={{ justifySelf: 'start', border: 'none', background: 'none', padding: 0, fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer', minHeight: isMobile ? 44 : undefined }}>
                      {RELEASE_OF_RECORD_WORDS.anyway}
                    </button>
                  ) : null}
                  {/* The prompt was answered: what is kept at the save, and the way back to waiting. */}
                  {releaseOverridden ? (
                    <span data-lien-release-override-taken style={{ fontSize: '0.78rem', display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.6rem', alignItems: 'center' }}>
                      <span>{RELEASE_OF_RECORD_WORDS.overrideTaken}</span>
                      <button type="button" data-lien-release-override-back onClick={() => setReleaseOverride(null)} style={{ border: 'none', background: 'none', padding: 0, fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer', minHeight: isMobile ? 44 : undefined }}>
                        {RELEASE_OF_RECORD_WORDS.overrideBack}
                      </button>
                    </span>
                  ) : null}
                  {/* Money or a check holds it and this person may not release it anyway: who can, in place of the press. */}
                  {releaseGate.hold && releaseGate.anyway === 'not_yours' ? (
                    <span data-lien-release-anyway-who style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {releaseGate.who ?? (releaseGate.why === 'check' ? RELEASE_OF_RECORD_WORDS.anywayCheckWho : RELEASE_OF_RECORD_WORDS.anywayOpenWho)}
                    </span>
                  ) : null}
                  {releaseAnyway != null && releaseGate.anyway === 'offered' ? (
                    <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.78rem' }}>
                      <span style={{ fontWeight: 600 }}>{releaseGate.why === 'check' ? RELEASE_OF_RECORD_WORDS.anywayCheckLabel : RELEASE_OF_RECORD_WORDS.anywayLabel}</span>
                      <span style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        <input type="text" data-lien-release-anyway-reason value={releaseAnyway} onChange={(e) => setReleaseAnyway(e.target.value)} placeholder={releaseGate.why === 'check' ? RELEASE_OF_RECORD_WORDS.anywayCheckExample : RELEASE_OF_RECORD_WORDS.anywayExample} autoComplete="off" style={{ flex: 1, minWidth: 0, padding: '0.35rem 0.5rem', fontFamily: 'inherit', fontSize: '0.8125rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-base)' }} />
                        <button type="button" onClick={() => setReleaseAnyway(null)} style={{ border: 'none', background: 'none', padding: 0, fontFamily: 'inherit', fontSize: '0.78rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                          Cancel
                        </button>
                      </span>
                    </label>
                  ) : null}
                </div>
                {/* Nothing opens here, so there is no sheet: on a phone (v2.4423) the same fields are full width in place and the three buttons are a grid. */}
                <label style={{ fontSize: '0.8125rem', display: 'block', marginBottom: '0.7rem' }}>
                  <span style={isMobile ? recordSheetLabel : { display: 'block', fontWeight: 500, marginBottom: '0.2rem' }}>Payment / satisfaction date</span>
                  <input type="date" value={releasePaymentDate} onChange={(e) => setReleasePaymentTyped(e.target.value)} style={isMobile ? recordSheetField : { padding: '0.4rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.8125rem' }} />
                </label>
                {releaseDayWhy ? (
                  <p data-lien-release-day-why role="alert" style={{ margin: '-0.4rem 0 0.7rem', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-red-700)' }}>
                    {releaseDayWhy}
                  </p>
                ) : null}
                {releaseDayAsk ? (
                  <p data-lien-release-day-ask role="alert" style={{ margin: '-0.4rem 0 0.7rem', fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--text-amber-800)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem 0.6rem' }}>
                    <span style={{ fontWeight: 600 }}>
                      <ValueSentence text={releaseDayAsk} />
                    </span>
                    <button type="button" data-lien-release-day-keep onClick={() => setReleaseDayKept(releasePaymentDayKey(releaseTarget?.affidavit.id ?? '', releasePaymentDate))} style={{ ...releaseOutline, padding: '0.25rem 0.7rem' }}>
                      {RELEASE_OF_RECORD_WORDS.payDayKeep}
                    </button>
                  </p>
                ) : null}
                {releaseDayKeptNote ? (
                  <p data-lien-release-day-kept role="note" style={{ margin: '-0.4rem 0 0.7rem', fontSize: '0.8125rem', color: 'var(--text-700)' }}>
                    {RELEASE_OF_RECORD_WORDS.payDayKept}
                  </p>
                ) : null}
                {isMobile ? <div style={{ marginBottom: '0.8rem' }}>{sheetSavedCopy}</div> : savedCopyRow}
                {/* The facts the paper would print as blank lines, named before the save (finding 825, v2.9234). It names and does not hold. */}
                {releaseBlanksWords ? (
                  <p data-lien-release-blanks={releaseBlanks.join(' ')} role="note" style={{ margin: '0 0 0.7rem', padding: '0.5rem 0.7rem', border: '1px solid var(--border-amber)', borderRadius: 8, fontSize: '0.8125rem', lineHeight: 1.45, fontWeight: 600, color: 'var(--text-amber-800)' }}>
                    {releaseBlanksWords}
                  </p>
                ) : null}
                <div data-lien-release-actions style={isMobile ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' } : { display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" onClick={printDoc} disabled={releasePaperDead} style={{ ...releaseOutline, ...releasePaperHeld }}>
                    Print for notarization
                  </button>
                  <button type="button" onClick={() => void downloadPdf()} disabled={pdfBusy || releasePaperDead} style={{ ...releaseOutline, cursor: pdfBusy ? 'wait' : 'pointer', ...releasePaperHeld }}>
                    {pdfBusy ? 'Building…' : 'Download PDF'}
                  </button>
                  <button type="button" onClick={() => void recordRelease()} disabled={busy || releaseDead} style={{ padding: '0.45rem 1rem', fontSize: '0.8125rem', background: '#15803d', color: 'white', border: 'none', borderRadius: 4, cursor: busy ? 'wait' : 'pointer', fontWeight: 600, ...releasePhoneButton, ...(isMobile ? { gridColumn: '1 / -1' } : {}), ...releaseHeld }}>
                    {busy ? 'Saving…' : 'Save release record'}
                  </button>
                </div>
                {/* The three presses are dead while money or a check holds the release (v2.9092): the reason and the day they open, right under them. */}
                {releaseGate.hold && releaseGate.pressWhy ? (
                  <p data-lien-release-held-why role="note" style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--text-700)' }}>
                    <ValueSentence text={releaseGate.pressWhy} />
                  </p>
                ) : null}
                {releaseOverridden && !releaseDead ? (
                  <p data-lien-release-save-first role="note" style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--text-700)' }}>
                    {RELEASE_OF_RECORD_WORDS.overrideSaveFirst}
                  </p>
                ) : null}
                {sheetNote}
              </>
            )}
          </>
        )}
      </div>
      {releaseLien ? preview : null}
      </div>
      {/* The window behind Release it anyway… with money still open (punch list #477). It writes nothing: the save does. */}
      {releaseOverrideOpen && releaseTarget && !releaseTarget.release && releaseGate.hold && releaseGate.anyway === 'boxed' ? (
        <LienReleaseOverrideWindow
          read={releaseOverrideRead({ job: [jobNumber, job.job_name?.trim()].filter(Boolean).join(' · '), owed: Number(releaseTarget.affidavit.amount) || null, open: claim.openBalance, payments: job.payments ?? [], bank: bankChecks, todayYmd: todayYmd() })}
          who={{ id: authUser?.id ?? '', name: profileName ?? '', role: authRole ?? '' }}
          onKeep={() => setReleaseOverrideOpen(false)}
          onRelease={(record) => {
            setReleaseOverride({ affidavitId: releaseTarget.affidavit.id, record })
            setReleaseOverrideOpen(false)
          }}
        />
      ) : null}
    </div>
  )
}
