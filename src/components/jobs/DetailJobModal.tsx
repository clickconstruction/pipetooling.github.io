import { CallButton } from '../messages/CallButton'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useQuickEstimateDoor } from '../../hooks/useQuickEstimateDoor'
import { QuickEstimateWizard } from '../estimates/QuickEstimateWizard'
import { WriteUpChangeGlyph } from '../dashboard/dashboardJobRowShared'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { canSeeWhatCustomersSee } from '../../lib/settingsGroups'
import { isOfficeRole } from '../../lib/doorRoles'
import { PersonJourneyStrips } from '../journeys/PersonJourneyStrips'
import { canOpenMoneyStory, moneyStoryHref } from '../../lib/jobs/moneyStoryDoor'
import { supabase } from '../../lib/supabase'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import {
  fetchStreetViewImageBlob,
  fetchStreetViewMeta,
  googleStreetViewPanoUrl,
} from '../../lib/fetchStreetViewPreview'
import { fetchJobWithDetailsById } from '../../lib/fetchJobWithDetailsById'
import { fetchUserNamesForIds } from '../../lib/scheduleDispatchHub'
import {
  formatJobDetailModalDateFromYmd,
  formatJobDetailModalDateTitleFromYmd,
} from '../../lib/formatJobDetailModalDateYmd'
import { deriveRecordedBillingActivityDetail } from '../../lib/stagesJobReferenceDates'
import { buildServiceTypeTradePill } from '../../lib/serviceTypeTradePill'
import { composePctCompleteNoteBody } from '../../lib/jobs/stagesPctNote'
import { isAssistantLike } from '../../lib/subcontractorLikeRole'
import {
  canExpandJobDetailMaterials,
  isStaffFullJobLedgerDetailRole,
  resolveJobWindowMode,
  showJobCostBreakdownTeamLabor,
  showJobDetailJobTotal,
  showJobDetailProfitSection,
} from '../../lib/jobDetailModalRole'
import { buildJobProfitSummary } from '../../lib/jobs/jobProfitSummary'
import { priorNumbersBare } from '../../lib/jobs/priorNumbers'
import { jobKindOfRow } from '../../lib/jobs/jobKind'
import JobKindChip from './JobKindChip'
import { jobCardChargesCountedFromLines, tallyPartsTotalFromLines } from '../../lib/fetchJobMaterialsCostSnapshot'
import { inKindCostTotal } from '../../lib/inKind/inKindCost'
import {
  scheduleFormatDateLongNoWeekday,
  scheduleFormatWeekdayOnly,
  scheduleFormatWindow,
} from '../../lib/jobScheduleChicago'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { rereadJobsClosedToMe } from '../../hooks/useJobsClosedToMe'
import { JOB_NOT_FOUND_WORDS, jobNotFoundOffersCheck } from '../../lib/jobs/jobNotFound'
import { companyWeekStartSundayContaining, getDefaultWeekRange, todayYmdInAppTz } from '../../utils/dateUtils'
import { JobCalendarModal } from './JobCalendarModal'
import { ShareJobButton, useShareJob } from './ShareJobButton'
import { SupplyHouseShareModal } from './SupplyHouseShareModal'
import { useJobAccountShares } from '../../hooks/useJobAccountShares'
import { useJobAccountStrips } from '../../hooks/useJobAccountStrips'
import { JobAccountsStrip } from './JobAccountsStrip'
import { stripHasOpen } from '../../lib/jobs/jobAccountStrip'
import { jobAccountHouseShortName, jobAccountShareIconTitle } from '../../lib/supplyHouseJobAccountsLedger'
import { useChecklistAddModal } from '../../contexts/ChecklistAddModalContext'
import { checklistJobModalPreset } from '../../lib/checklistJobPreset'
import { renderAccountManChip } from './jobsStagesRowShared'
import { buildAccountManDisplay } from '../../lib/jobs/accountMan'
import type { JobShareFields } from '../../lib/jobShare'
import { ScheduleJobModal } from './ScheduleJobModal'
import { isSubcontractorLikeRole } from '../../lib/subcontractorLikeRole'
import { useJobFormModal } from '../../contexts/JobFormModalContext'
import { useToastContext } from '../../contexts/ToastContext'
import { usePromptDialog } from '../../contexts/ConfirmDialogContext'
import { useUpdateFocusOpenerBridge } from '../../contexts/UpdateFocusOpenerBridgeContext'
import { useAuth, type UserRole } from '../../hooks/useAuth'
import { JobReviewLine } from '../ratings/JobReviewLine'
import { JobTargetLine } from './JobTargetLine'
import PaidJobEmailSendModal from './PaidJobEmailSendModal'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useJobMaterialsCostSnapshot } from '../../hooks/useJobMaterialsCostSnapshot'
import { useJobDetailSubLaborCost } from '../../hooks/useJobDetailSubLaborCost'
import { useJobDetailTeamLabor } from '../../hooks/useJobDetailTeamLabor'
import { useJobDetailScheduleAndSessions } from '../../hooks/useJobDetailScheduleAndSessions'
import { useJobClockSessionBounds } from '../../hooks/useJobClockSessionBounds'
import { useJobThreadNotesForModal } from '../../hooks/useJobThreadNotesForModal'
import { formatClockSessionTimestampPartsChicago } from '../../lib/formatClockSessionTimestamp'
import { JobDetailMaterialsCostSection } from './JobDetailMaterialsCostSection'
import { JobDetailProfitSection } from './JobDetailProfitSection'
import { JobDetailCostsSummaryCard } from './JobDetailCostsSummaryCard'
import { buildJobCostsSummaryCard } from '../../lib/jobs/jobCostsSummaryCard'
import { PartnerJobSplitPanel } from '../partnerships/PartnerJobSplitPanel'
import JobChargesTimelineStandalone from './JobChargesTimelineStandalone'
import { JobDetailScheduleSessionsSection } from './JobDetailScheduleSessionsSection'
import { JobLedgerStatusPipeline } from './JobLedgerStatusPipeline'
import { JOB_STEPPER_LABELS, type JobStepperStatus } from '../../lib/jobs/jobStatusStepper'
import { buildEditJobBillingBar } from '../../lib/jobs/editJobBillingBar'
import { crewJobWindowBar, crewStampOffer, viewerOnCrew, type JobWindowBarKey, type JobWindowVerb } from '../../lib/jobs/jobWindowBar'
import { JOB_WINDOW_BODY_SCROLL, jobWindowBarStandsDown } from '../../lib/jobs/jobWindowSheets'
import { canTagInJobNotes } from '../../lib/jobs/noteTags'
import { accountQuietWords, jobAccountsLine, jobWindowMoneyLine, type JobWindowSheetDoors, type JobWindowSheetKey } from '../../lib/jobs/jobWindowPhone'
import { stripStateWord } from '../../lib/jobs/jobAccountStrip'
import { JobPhotosWindowLazy } from '../photos/JobPhotosWindowLazy'
import { JobWindowThread, JobWindowWho, PhoneFold, PhoneRow, PhoneSectionTitle } from './JobWindowPhoneSections'
import { JobWindowMoreSheet } from './JobWindowMoreSheet'
import { watchSmallPresses } from './jobWindowPressPad'
import { CREW_FOLD_TITLES, crewBlockLabel, crewFolds, crewQuietLine, crewSheetRows, keepCrewFolds, lastNoteWords, ourLeadWords, readCrewFolds, showsOurLead, type CrewFoldKey, type CrewNoteSource, type OurLeadWords } from '../../lib/jobs/jobWindowCrewPhone'
import { useJobLeadContact } from '../../hooks/useJobLeadContact'
import { useMyJobChanges } from '../../hooks/useMyJobChanges'
import { CHANGES_ON_THIS_JOB, changeThreadItems, changeThreadLines, heldChangeLines } from '../../lib/jobChanges/changeReceiptLines'
import { sortJobThreadActivity } from '../../lib/jobThreadActivitySort'
import JobChangeHeldRows from './JobChangeHeldRows'
import { useMySubPay } from '../../hooks/useMySubPay'
import { OPEN_YOUR_PORTAL, subPayWords } from '../../lib/jobs/subPayRow'
import { useFirstAssistantDispatchPhone } from '../../hooks/useFirstAssistantDispatchPhone'
import { CrewTodaysWork } from './CrewTodaysWork'
import { foldCountWords, keepPhoneFolds, nextOnSite, NOTHING_SCHEDULED, OPEN_THE_CALENDAR, PHONE_FOLDS, readPhoneFolds, waitingOnWords, type PhoneFoldKey } from '../../lib/jobs/jobWindowPhoneSections'
import type { JobThreadStampKind } from '../../lib/jobThreadNoteStampBody'
import { JobWindowActionBar, JobWindowNoteSheet } from './JobWindowActionBar'
import { JobHandoff } from '../jobHandoff/Handoff'
import { JobThreadNotesPanel } from '../JobThreadNotesPanel'
import { useJobEstimateAuthor } from '../../hooks/useJobEstimateAuthor'
import { jobPeopleRows } from '../../lib/jobs/jobPeople'
import { EstimateAuthorChip } from './EstimateAuthorChip'
import { readsCustomerLinesInJobUpdates } from '../../lib/gc/access'
import { useJobMessages } from '../../hooks/useJobMessages'
import { useJobThreadSummary } from '../../hooks/useJobThreadSummary'
import { buildThreadSummary } from '../../lib/jobs/threadSummary'
import { JobThreadSummary } from './JobThreadSummary'
import { MyMailJobLine } from '../messages/myMail/MyMailJobLine'
import { useLedgerDisplayPrefixes } from '../../contexts/LedgerDisplayPrefixContext'
import { formatJobLedgerNumberLabel, resolveJobLedgerPrefix } from '../../lib/ledgerDisplayPrefixes'
import { customerLinesForJobUpdates } from '../../lib/jobs/jobUpdatesCustomerLines'
import { jobBoxJobName, jobBoxOffered } from '../../lib/messages/jobBox'
import { JobCustomerBox } from './JobCustomerBox'
import { JobCustomerSheet } from './JobCustomerSheet'
import { RecordQuestions } from '../developments/RecordQuestions'
import { contactForCustomer } from '../../lib/messages/messagesIo'
import { messagesThreadHref } from '../../lib/messages/customerThread'
import JobReportsModal from '../JobReportsModal'
import AdditionalReportModal from '../AdditionalReportModal'
import { canLeaveJobFieldReport } from '../../lib/canLeaveJobFieldReport'
import { formatDispatchNoteDaysAgoShortPhrase } from '../../utils/dispatchNoteDisplay'
import type { JobWithDetails } from '../../types/jobWithDetails'
import type { LimitedJobDetailSnapshot } from '../../types/limitedJobDetailSnapshot'
import CustomerPortalGlobeButton from '../customers/CustomerPortalGlobeButton'
import { MessagesButton } from '../messages/MessagesButton'
import GcHardHatIcon from '../icons/GcHardHatIcon'
import DevelopmentHouseIcon from '../icons/DevelopmentHouseIcon'
import { DEVELOPMENT_LINE_NAV, developmentLineTitle } from '../../lib/developments/developmentWindow'
import { openDevelopmentFromWindow } from '../../lib/developments/developmentWindowDoor'
import { scheduleDispatchWeekUrl } from '../../lib/scheduleDispatchDayLink'
import { recordViewerNavClick } from '../../lib/navClickViewer'
import { EmptyState } from '../EmptyState'
import { JobPlansSection, type JobPlansSectionState } from './JobPlansSection'
import { JobStageChecklistStrip, type OpenStageChecklistAsk } from '../stageChecklists/JobStageChecklistStrip'
import { JobPhotosStrip } from '../photos/JobPhotosStrip'
import { JobPaintedMapsStrip } from '../paintedMap/JobPaintedMapsStrip'
import { JobTripsLine } from '../trips/JobTripsLine'
import { useJobTrips } from '../../hooks/useJobTrips'
import { developmentDoorFor } from '../../lib/developments/readDoor'
import { MoneyText } from '../Money'
import type { DetailJobModalAssignedJobRow } from '../../lib/jobs/detailJobModalRows'

export type DetailJobScheduleContext = {
  workDate: string
  timeStart: string
  timeEnd: string
  note: string | null
}

export type { DetailJobModalAssignedJobRow }

type Props = {
  open: boolean
  onClose: () => void
  jobId: string
  scheduleContext: DetailJobScheduleContext | null
  authRole: string | null
  /** Dashboard assigned jobs (team); used to enrich limited path. */
  assignedJobsRows: DetailJobModalAssignedJobRow[]
  /** My schedule row label (`HCP · job_name`); used for immediate title before fetch completes. */
  prefillRowLabel?: string | null
  /** From Assigned Jobs when opening My schedule; maps link before fetch completes when set. */
  prefillAddress?: string | null
  /** After Edit job save from this modal (e.g. refresh schedule hub). */
  onEditJobSaved?: () => void
  /** Auto-open the Share-with-supply-house modal once the job loads (v2.1610 — Dispatch inbox one-click). */
  autoOpenSupplyHouseShare?: boolean
  /** Open a stage's checklist sheet on a check once the strip reads (punch list #245: the Dispatch inbox's Open the check). */
  openStageChecklist?: OpenStageChecklistAsk | null
  /**
   * Job-window embedding (v2.1675): render as the window's Job tab — no own
   * overlay/card, no Escape listener, no ✕/Close (the window owns them).
   */
  paneMode?: boolean
  /** Pane mode: bump to re-run loadDetail after the Edit/Bill tabs save (autosave slices flush). */
  externalRefreshKey?: number
  /** Pane mode: reports the stacked-satellite state so the window's Escape owner can hold fire. */
  onEscBlockedChange?: ((blocked: boolean) => void) | null
  /**
   * Pane mode (v2.1676): hide everything BELOW the title/icons/Street-View
   * header. The Job window keeps this component mounted on every tab so the
   * shared header (and its live icon handlers + satellites) ride along; only
   * the read-view body yields to the Edit/Bill panes.
   */
  paneBodyHidden?: boolean
  /** Pane mode at desktop (v2.6539): the window draws the title row itself, so the pane's own title stays out; the action row stays. */
  paneTitleHidden?: boolean
  /** Pane mode (v2.3182): the Job tab's Costs card asks the window to switch tabs. */
  onRequestTab?: ((tab: 'edit' | 'bill' | 'costs') => void) | null
  /** Punch list #30, PR 2b: the job window keeps the loaded job for its phone action bar. */
  onJobLoaded?: ((job: JobWithDetails) => void) | null
  /** Pane mode on a phone (punch list #189, PR 4): the pane's half of the window's phone bar; null off a phone. */
  onPhoneBarChange?: ((bar: JobPanePhoneBar | null) => void) | null
  /** Pane mode on a phone (punch list #355, v2.7271): the doors the window's ⋯ sheet draws and the press that opens one; null off a phone. */
  onPhoneDoorsChange?: ((doors: JobPanePhoneDoors | null) => void) | null
  /** Pane mode on a phone: the bar's verb, so the money line ends in the same act, and its press. */
  phoneVerb?: JobWindowVerb | null
  onPhoneVerb?: (() => void) | null
}

/** The sheet's doors the pane answers: every row but the window's own ? card. */
export type JobPanePhoneDoorKey = Exclude<JobWindowSheetKey, 'legend'>

/**
 * What the Job pane gives the job window's ⋯ sheet on a phone (punch list #355, v2.7271): which doors are open for
 * this viewer and job, the trade for the quiet line, and the press that opens a door with the pane's own handlers.
 */
export type JobPanePhoneDoors = { doors: JobWindowSheetDoors; trade: string | null; press: (key: JobPanePhoneDoorKey) => void }

/** The presses on the job window's phone bar that only the Job pane can answer. */
export type JobPanePhoneBarKey = 'arrived' | 'leaving' | 'note'

/**
 * What the Job pane gives the job window's phone bar (punch list #189, PR 4): the stamp a viewer on
 * the crew is due (`crewStampOffer`, null off the crew) and the press that answers Arrived, Leaving
 * and Note with the pane's own handlers, Note opening the pane's note sheet over the composer's draft.
 * `noteOpen` says that sheet is up, so the window stands its bar down under it (`jobWindowBarStandsDown`).
 * `noteSaves` counts the notes the sheet has saved, so the window can tell a sheet shut by Save from one shut by a
 * cancel (finding 537, `tabAfterNoteSheet`).
 */
export type JobPanePhoneBar = { stamp: JobThreadStampKind | null; press: (key: JobPanePhoneBarKey) => void; noteOpen?: boolean; noteSaves?: number }

/** Split on first ` · ` so job names containing ` · ` stay intact. */
export function splitScheduleDetailRowLabel(label: string): { hcp: string; jobName: string } {
  const t = label.trim()
  const sep = ' · '
  const i = t.indexOf(sep)
  if (i === -1) return { hcp: '—', jobName: t || '—' }
  return {
    hcp: t.slice(0, i).trim() || '—',
    jobName: t.slice(i + sep.length).trim() || '—',
  }
}

/** Name-first title (v2.1529): the job name carries the header; the number rides as a chip when present. The window's own title row (v2.6539) reads it too. */
export function formatJobDetailModalTitleParts(
  hcp: string | null | undefined,
  jobName: string | null | undefined,
): { num: string | null; name: string } {
  const h = (hcp ?? '').trim()
  const n = (jobName ?? '').trim() || '—'
  return { num: h || null, name: n }
}

function googleMapsSearchUrlForAddress(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`
}

function formatCurrency(n: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)
}

function jobDetailBillingHoverTitle(
  isoYmd: string | null | undefined,
  activityTooltip: string | null | undefined,
): string | undefined {
  const iso = formatJobDetailModalDateTitleFromYmd(isoYmd)
  const tip = activityTooltip?.trim()
  if (iso && tip) return `${iso} — ${tip}`
  if (iso) return iso
  if (tip) return tip
  return undefined
}

/** Subtle panel behind a label/value pair (Job Detail date band). */
const detailRowSoftBoxStyle: CSSProperties = {
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box',
  padding: '0.6rem 0.75rem',
  background: 'var(--bg-subtle)',
  border: '1px solid #e8eaee',
  borderRadius: 8,
}

function StackedClockSessionTimestamp({
  parts,
}: {
  parts: { date: string; time: string; relative: string } | null
}) {
  if (!parts) return <span>—</span>
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        lineHeight: 1.25,
      }}
    >
      <span>{parts.date}</span>
      <span>{parts.time}</span>
      <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 2 }}>
        ({parts.relative})
      </span>
    </div>
  )
}

function DetailRow({
  label,
  children,
  noBottomMargin,
  centered,
  softBox,
}: {
  label: string
  children: ReactNode
  /** Use inside flex/grid bands that provide gap; default keeps spacing for stacked rows. */
  noBottomMargin?: boolean
  /** Label + value aligned to center (Job Detail date/status/revenue band). */
  centered?: boolean
  /** Light filled panel (three date rows in Job Detail). */
  softBox?: boolean
}) {
  const bottom = noBottomMargin ? 0 : '0.65rem'
  const valueStyle: CSSProperties = {
    fontSize: '0.9375rem',
    color: 'var(--text-strong)',
    wordBreak: 'break-word',
    ...(centered
      ? { display: 'flex', justifyContent: 'center', flexWrap: 'wrap', textAlign: 'center' }
      : {}),
  }
  const inner = (
    <>
      <div
        style={{
          fontSize: '0.8125rem',
          fontWeight: 500,
          color: 'var(--text-muted)',
          marginBottom: 2,
          textAlign: centered ? 'center' : 'left',
        }}
      >
        {label}
      </div>
      <div style={valueStyle}>{children}</div>
    </>
  )
  return (
    <div
      style={{
        marginBottom: bottom,
        textAlign: centered ? 'center' : 'left',
        ...(softBox ? detailRowSoftBoxStyle : {}),
      }}
    >
      {inner}
    </div>
  )
}

const customerPanelValueStyle: CSSProperties = {
  fontSize: '0.9375rem',
  color: 'var(--text-strong)',
  wordBreak: 'break-word',
}

const customerPanelMissingPlaceholderStyle: CSSProperties = {
  ...customerPanelValueStyle,
  color: 'var(--text-faint)',
}

export function DetailJobModalCustomerPanel({
  customerName,
  customerPhone,
  customerEmail,
  gcCustomerName,
  developmentName,
  developmentId,
  customerId,
  onLeave,
  onOpenCustomerDoor,
  ourLead,
}: {
  /**
   * A subcontractor's window (punch list #355, v2.7380): who runs the job for us and their number stand where the
   * customer's number and email were. Null while the read is out; absent for everyone else.
   */
  ourLead?: OurLeadWords | null
  customerName: string | null | undefined
  customerPhone: string | null | undefined
  customerEmail: string | null | undefined
  gcCustomerName?: string | null
  developmentName?: string | null
  /** With the id the house line is a door to the development (punch list #208 PR 2): its window since v2.8782, its page before. */
  developmentId?: string | null
  /** The customer's portal globe (v2.3262) renders beside the name when set — office roles only (the button gates itself). */
  customerId?: string | null
  /** The window closes before the Messages button opens the customer's thread (residential R2). */
  onLeave?: () => void
  /**
   * The customer's door (v2.5629, punch list #124): the bubble opens the customer's sheet over the window instead of
   * leaving. Since punch list #125 PR 7 (v2.6717) the ✉️ chip opens it on Email, so an email to the customer goes from
   * the office and lands in their thread, where a `mailto:` on the person's own mail app recorded nothing.
   */
  onOpenCustomerDoor?: (kind?: 'text' | 'email') => void
}) {
  const { showToast } = useToastContext()
  const promptDialog = usePromptDialog()
  const name = customerName?.trim() ?? ''
  const forSub = ourLead !== undefined
  const phone = forSub ? (ourLead?.phone ?? '') : (customerPhone?.trim() ?? '')
  const email = forSub ? '' : (customerEmail?.trim() ?? '')
  const gcNameRaw = gcCustomerName?.trim() ?? ''
  // v2.1529 (Option B): the GC line only earns its row when it names a DIFFERENT
  // company — "Hadlow Construction Group" twice was pure noise.
  const gcName = gcNameRaw.toLowerCase() === name.toLowerCase() ? '' : gcNameRaw
  const devName = developmentName?.trim() ?? ''
  const navigateToDevelopment = useNavigate()
  const { pathname } = useLocation()

  const openTel = () => {
    if (phone) openInExternalBrowser(`tel:${phone}`)
  }
  /** The address, copied (#125 PR 7): the clipboard, or a window to copy from when the app cannot reach it. */
  const copyEmail = async () => {
    if (!email) return
    try {
      await navigator.clipboard.writeText(email)
      showToast('Email address copied', 'success')
    } catch {
      await promptDialog({ title: 'Copy the email address', message: 'The app could not reach the clipboard. Select the address below and copy it.', defaultValue: email, confirmLabel: 'I copied it' })
    }
  }
  /** The ✉️ chip: the customer's sheet on Email when the window has the door; with no door, the address is copied. */
  const openEmailDoor = () => {
    if (!email) return
    if (onOpenCustomerDoor) onOpenCustomerDoor('email')
    else void copyEmail()
  }

  const contactChipStyle: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    border: '1px solid var(--border-strong)',
    borderRadius: 999,
    padding: '0.22rem 0.7rem',
    fontSize: '0.8125rem',
    color: 'var(--text-link)',
    cursor: 'pointer',
    maxWidth: '100%',
    minWidth: 0,
  }
  const missingChipStyle: CSSProperties = {
    ...contactChipStyle,
    color: 'var(--text-faint)',
    borderStyle: 'dashed',
    cursor: 'default',
  }
  const chipTextStyle: CSSProperties = {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  }
  const copyPressStyle: CSSProperties = {
    flexShrink: 0,
    border: '1px solid var(--border-strong)',
    borderRadius: 999,
    background: 'var(--surface)',
    color: 'var(--text-muted)',
    fontSize: '0.8125rem',
    lineHeight: 1,
    padding: '0.22rem 0.45rem',
    cursor: 'pointer',
  }

  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
        <span style={name ? { fontSize: '1.02rem', fontWeight: 600, wordBreak: 'break-word', minWidth: 0 } : customerPanelMissingPlaceholderStyle}>
          {name || '[missing customer name]'}
        </span>
        {/* 🌐 the customer's portal (v2.3262) — the same globe + modal as the Edit
            tab's Customer row and the Pipeline rows, in the same place: next to
            the name it belongs to. */}
        {customerId && name ? (
          <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', flexShrink: 0 }}>
            <CustomerPortalGlobeButton customerId={customerId} customerName={name} size={15} />
            <MessagesButton customerId={customerId} customerName={name} size={15} {...(onLeave ? { onOpen: onLeave } : {})} {...(onOpenCustomerDoor ? { onPressInstead: onOpenCustomerDoor } : {})} />
          </span>
        ) : null}
      </div>
      {gcName ? (
        <div
          title="GC/Builder for this job"
          style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: 2, fontSize: '0.8125rem', color: 'var(--text-muted)' }}
        >
          <GcHardHatIcon size={12} />
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{gcName}</span>
        </div>
      ) : null}
      {devName && developmentId ? (
        <button
          type="button"
          title={developmentLineTitle(devName)}
          data-testid="job-detail-development-door"
          data-nav={DEVELOPMENT_LINE_NAV}
          onClick={(e) => {
            e.stopPropagation()
            // The same door as a bid's house line (v2.8782): this window closes and the Development window opens, with its press on to the page.
            onLeave?.()
            openDevelopmentFromWindow({ id: developmentId, name: devName }, pathname, navigateToDevelopment)
          }}
          style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: 2, padding: 0, border: 'none', background: 'none', font: 'inherit', fontSize: '0.8125rem', color: 'var(--text-link)', cursor: 'pointer', maxWidth: '100%' }}
        >
          <DevelopmentHouseIcon size={12} />
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{devName}</span>
          <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>· Open ›</span>
        </button>
      ) : devName ? (
        <div
          title="Development for this job"
          style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: 2, fontSize: '0.8125rem', color: 'var(--text-muted)' }}
        >
          <DevelopmentHouseIcon size={12} />
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{devName}</span>
        </div>
      ) : null}
      {forSub && ourLead ? (
        <div data-testid="customer-panel-our-lead" style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: 'var(--text-strong)' }}>
          <span style={{ fontWeight: 600 }}>{ourLead.name}</span> <span style={{ color: 'var(--text-muted)' }}>{ourLead.note}</span>
        </div>
      ) : null}
      <div style={forSub && !ourLead ? { display: 'none' } : { display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: forSub ? '0.3rem' : '0.5rem' }}>
        {phone && !forSub ? (
          <CallButton site="job-detail" number={phone} name={name} verb={phone} ariaLabel="Customer phone — call number" style={contactChipStyle} />
        ) : phone ? (
          <span
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation()
              openTel()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.stopPropagation()
                openTel()
              }
            }}
            title="Call phone number"
            aria-label={forSub ? `Call ${ourLead?.name ?? 'the office'}` : 'Customer phone — call number'}
            style={contactChipStyle}
          >
            📞 <span style={chipTextStyle}>{phone}</span>
          </span>
        ) : (
          <span style={missingChipStyle} title="No phone on file">📞 <span style={chipTextStyle}>no phone</span></span>
        )}
        {email ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', minWidth: 0, maxWidth: '100%' }}>
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation()
                openEmailDoor()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  openEmailDoor()
                }
              }}
              title={onOpenCustomerDoor ? 'Email the customer from the office' : 'Copy the email address'}
              aria-label={onOpenCustomerDoor ? 'Customer email — email them from the office' : 'Customer email — copy the address'}
              style={contactChipStyle}
              data-testid="customer-email-chip"
            >
              ✉️ <span style={chipTextStyle}>{email}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                void copyEmail()
              }}
              aria-label="Copy the email address"
              title="Copy the email address"
              style={copyPressStyle}
              data-testid="customer-email-copy"
            >
              ⧉
            </button>
          </span>
        ) : forSub ? null : (
          <span style={missingChipStyle} title="No email on file">✉️ <span style={chipTextStyle}>no email</span></span>
        )}
      </div>
    </div>
  )
}

const detailJobFilesPlansButtonStyle: CSSProperties = {
  display: 'inline-block',
  padding: '0.35rem 0.65rem',
  fontSize: '0.875rem',
  background: 'var(--surface)',
  border: '1px solid var(--border-indigo-soft)',
  borderRadius: 4,
  cursor: 'pointer',
  color: 'var(--text-blue-700)',
}

export type JobDetailAddLinkTarget = {
  field: 'google_drive_link' | 'job_pictures_link'
  label: string
}

/** The phone's one-line rows (punch list #355): a label, the words, and the act in blue words at the end. */
/** ⋯ and ✕ at the right of the crew's title on a phone: 44 px each, as the tabbed window's. */
const crewPinStyle: CSSProperties = { width: 44, height: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, margin: 0, border: 'none', background: 'none', color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1, cursor: 'pointer', borderRadius: 10 }
const phoneLineRow: CSSProperties = { display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.25rem 0.4rem', minHeight: 44, padding: '0.5rem 0', borderTop: '1px solid var(--border)', fontSize: '0.9375rem' }
const phoneLineDoor: CSSProperties = { display: 'inline-flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.25rem 0.4rem', minWidth: 0, padding: 0, border: 'none', background: 'none', font: 'inherit', textAlign: 'left', cursor: 'pointer', color: 'inherit' }
const phoneLineLabel: CSSProperties = { fontWeight: 700, color: 'var(--text-strong)' }
const phoneLineText: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.875rem', minWidth: 0 }
const phoneLineAct: CSSProperties = { padding: 0, border: 'none', background: 'none', font: 'inherit', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-link)', cursor: 'pointer' }

/**
 * Customer Files / Customer Photos icon pair above the Address block. Blue =
 * link set (opens it); grey = missing (opens the add-link modal for roles
 * that can edit the job; inert for subcontractor-like viewers).
 */
function JobDetailLinkIcons({
  googleDriveLink,
  jobPicturesLink,
  canEdit,
  onAddLink,
}: {
  googleDriveLink: string | null | undefined
  jobPicturesLink: string | null | undefined
  canEdit: boolean
  onAddLink: (target: JobDetailAddLinkTarget) => void
}) {
  const items: Array<{
    field: JobDetailAddLinkTarget['field']
    label: string
    openLabel: string
    url: string
    path: string
  }> = [
    {
      field: 'google_drive_link',
      label: 'Customer Files',
      openLabel: 'Open Drive folder',
      url: googleDriveLink?.trim() ?? '',
      path: 'M403 378.9L239.4 96L400.6 96L564.2 378.9L403 378.9zM265.5 402.5L184.9 544L495.4 544L576 402.5L265.5 402.5zM218.1 131.4L64 402.5L144.6 544L301 272.8L218.1 131.4z',
    },
    {
      field: 'job_pictures_link',
      label: 'Customer Photos',
      openLabel: 'Open photos',
      url: jobPicturesLink?.trim() ?? '',
      path: 'M128 160C128 124.7 156.7 96 192 96L512 96C547.3 96 576 124.7 576 160L576 416C576 451.3 547.3 480 512 480L192 480C156.7 480 128 451.3 128 416L128 160zM56 192C69.3 192 80 202.7 80 216L80 512C80 520.8 87.2 528 96 528L456 528C469.3 528 480 538.7 480 552C480 565.3 469.3 576 456 576L96 576C60.7 576 32 547.3 32 512L32 216C32 202.7 42.7 192 56 192zM224 224C241.7 224 256 209.7 256 192C256 174.3 241.7 160 224 160C206.3 160 192 174.3 192 192C192 209.7 206.3 224 224 224zM420.5 235.5C416.1 228.4 408.4 224 400 224C391.6 224 383.9 228.4 379.5 235.5L323.2 327.6L298.7 297C294.1 291.3 287.3 288 280 288C272.7 288 265.8 291.3 261.3 297L197.3 377C191.5 384.2 190.4 394.1 194.4 402.4C198.4 410.7 206.8 416 216 416L488 416C496.7 416 504.7 411.3 508.9 403.7C513.1 396.1 513 386.9 508.4 379.4L420.4 235.4z',
    },
  ]
  return (
    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
      {items.map((it) => {
        const has = it.url !== ''
        const inert = !has && !canEdit
        const title = has
          ? `${it.label} — ${it.openLabel}`
          : canEdit
            ? `${it.label} — no link yet, click to add one`
            : `${it.label} — no link yet`
        return (
          <button
            key={it.field}
            type="button"
            disabled={inert}
            onClick={(e) => {
              e.stopPropagation()
              if (has) openInExternalBrowser(it.url)
              else if (canEdit) onAddLink({ field: it.field, label: it.label })
            }}
            title={title}
            aria-label={title}
            style={{
              padding: '0.15rem',
              background: 'none',
              border: 'none',
              cursor: inert ? 'default' : 'pointer',
              color: has ? 'var(--text-blue-500)' : 'var(--text-faint)',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1.35em" height="1.35em" fill="currentColor" aria-hidden="true">
              <path d={it.path} />
            </svg>
          </button>
        )
      })}
    </div>
  )
}

function DetailJobModalFilesPlansRow({
  jobPlansLink,
}: {
  jobPlansLink: string | null | undefined
}) {
  const plans = jobPlansLink?.trim() ?? ''
  if (!plans) return null
  return (
    <div
      style={{
        marginTop: '0.75rem',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
        gap: '0.75rem',
        alignItems: 'start',
      }}
    >
      <div style={{ minWidth: 0, textAlign: 'center' }}>
        <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-muted)', marginBottom: 6 }}>Job Plans</div>
        <button type="button" onClick={() => openInExternalBrowser(plans)} style={detailJobFilesPlansButtonStyle}>
          Open plans
        </button>
      </div>
    </div>
  )
}

/**
 * The crew's plans (punch list #276): the Plans section the office window's Documents tab mounts (v2.6298), so a
 * helper or a subcontractor reads *Building from* and presses **Add our as-built** on their own window, which this
 * one is for every role outside the full window's five. The database holds them to their own as-builts on their own
 * jobs (v2.6583) and reads them the part their job builds from, on a development too (v2.6604). The old *Open plans*
 * row on the job's mirrored link stays only while the section reads no part, for a job whose plans are one pasted link.
 */
function DetailJobModalPlans({
  job,
  onWords,
}: {
  job: { id: string; job_name?: string | null; click_number?: string | null; hcp_number?: string | null; job_plans_link: string | null | undefined }
  /** The current set in a few words, for the fold that holds this on the crew's phone (punch list #355, Today's work). */
  onWords?: (words: string) => void
}) {
  const [state, setState] = useState<JobPlansSectionState>('loading')
  return (
    <div data-testid="detail-job-plans" data-state={state} style={{ marginTop: '0.75rem', display: 'grid', gap: '0.5rem' }}>
      <JobPlansSection job={job} onState={setState} onCurrentWords={onWords} headingHidden={Boolean(onWords)} />
      {state === 'no-part' || state === 'failed' ? <DetailJobModalFilesPlansRow jobPlansLink={job.job_plans_link} /> : null}
    </div>
  )
}

function mergeLimitedFromAssignedAndLedger(
  assigned: DetailJobModalAssignedJobRow | undefined,
  ledger: LimitedJobDetailSnapshot | null,
): LimitedJobDetailSnapshot | null {
  if (ledger) return ledger
  if (!assigned) return null
  return {
    id: assigned.id,
    hcp_number: assigned.hcp_number,
    job_name: assigned.job_name,
    job_address: assigned.job_address,
    google_drive_link: assigned.google_drive_link,
    job_pictures_link: assigned.job_pictures_link ?? null,
    job_plans_link: assigned.job_plans_link,
    revenue: assigned.revenue,
    project_id: assigned.project_id ?? null,
    customer_id: (assigned as { customer_id?: string | null }).customer_id ?? null,
    customer_name: null,
    customer_email: null,
    customer_phone: null,
    gc_customer_name: null,
    development_name: null,
    development_id: null,
    last_work_date: null,
    status: 'working',
    service_type_name: null,
  }
}

async function fetchLimitedLedgerRow(jobId: string): Promise<LimitedJobDetailSnapshot | null> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('jobs_ledger')
          .select(
            'id, hcp_number, job_name, job_address, google_drive_link, job_pictures_link, job_plans_link, revenue, project_id, customer_id, customer_name, customer_email, customer_phone, last_work_date, status, account_manager_user_id, account_manager_relationship, account_manager:account_manager_user_id(name), gc_customer:gc_customer_id(name), development:development_id(id, name), service_types:service_type_id(name)',
          )
          .eq('id', jobId)
          .maybeSingle(),
      'DetailJobModal limited jobs_ledger',
    )
    if (!data || typeof data !== 'object' || !('id' in data)) return null
    const r = data as {
      id: string
      hcp_number: string
      job_name: string
      job_address: string
      google_drive_link: string | null
      job_pictures_link: string | null
      job_plans_link: string | null
      revenue: number | null
      project_id: string | null
      customer_id: string | null
      customer_name: string | null
      customer_email: string | null
      customer_phone: string | null
      last_work_date: string | null
      status: string
      gc_customer?: { name: string | null } | { name: string | null }[] | null
      development?: { id: string; name: string | null } | { id: string; name: string | null }[] | null
      service_types?: { name: string } | null
    }
    const { service_types: st, gc_customer: gcEmbed, development: devEmbed, account_manager: amEmbed, ...rest } = r as typeof r & {
      account_manager?: { name: string | null } | { name: string | null }[] | null
    }
    const gcOne = Array.isArray(gcEmbed) ? gcEmbed[0] ?? null : gcEmbed ?? null
    const devOne = Array.isArray(devEmbed) ? devEmbed[0] ?? null : devEmbed ?? null
    const amOne = Array.isArray(amEmbed) ? amEmbed[0] ?? null : amEmbed ?? null
    return {
      ...rest,
      gc_customer_name: gcOne?.name ?? null,
      development_name: devOne?.name ?? null,
      development_id: devOne?.id ?? null,
      account_manager_name: amOne?.name ?? null,
      service_type_name: st?.name ?? null,
    } as LimitedJobDetailSnapshot
  } catch {
    return null
  }
}

export default function DetailJobModal({
  open,
  onClose,
  jobId,
  scheduleContext,
  authRole,
  assignedJobsRows,
  prefillRowLabel = null,
  prefillAddress = null,
  onEditJobSaved,
  autoOpenSupplyHouseShare = false,
  openStageChecklist = null,
  paneMode = false,
  onRequestTab = null,
  onJobLoaded = null,
  onPhoneBarChange = null,
  onPhoneDoorsChange = null,
  phoneVerb = null,
  onPhoneVerb = null,
  externalRefreshKey = 0,
  onEscBlockedChange = null,
  paneBodyHidden = false,
  paneTitleHidden = false,
}: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fullJob, setFullJob] = useState<JobWithDetails | null>(null)
  const [limitedJob, setLimitedJob] = useState<LimitedJobDetailSnapshot | null>(null)
  const [streetViewImgUrl, setStreetViewImgUrl] = useState<string | null>(null)
  const [streetViewLatLng, setStreetViewLatLng] = useState<{ lat: number; lng: number } | null>(null)
  const [streetViewLoading, setStreetViewLoading] = useState(false)
  const [paidEmailModalOpen, setPaidEmailModalOpen] = useState(false)
  const streetViewBlobUrlRef = useRef<string | null>(null)
  const detailFetchIdRef = useRef(0)
  /** Job id the current fullJob/limitedJob belong to — same-id refreshes keep data on screen (v2.1757). */
  const lastLoadedJobIdRef = useRef<string | null>(null)
  const [materialsCostRefreshKey, setMaterialsCostRefreshKey] = useState(0)
  const [scheduleTimeSectionOpen, setScheduleTimeSectionOpen] = useState(false)
  const [jobDetailScheduleSessionsFilter, setJobDetailScheduleSessionsFilter] = useState('')
  const [reportsModalOpen, setReportsModalOpen] = useState(false)
  /** Leave Report from the window (punch list #135, v2.5688): the ＋ Report chip in the activity header opens the per-job form over the pane. */
  const [leaveReportOpen, setLeaveReportOpen] = useState(false)
  // Archived users are hidden by the users RLS for non-dev viewers, so the team_members
  // embed comes back with a null name and the list showed raw UUIDs. Resolve those via
  // the RPC-backed helper (list_user_display_names), which can name archived users.
  const [teamMemberNameFallback, setTeamMemberNameFallback] = useState<Map<string, string>>(new Map())
  // v2.6694: the author of the signed estimate the job came from is one of the job's people and wears the E chip.
  const estimateAuthor = useJobEstimateAuthor(fullJob?.id ?? null)
  useEffect(() => {
    const missing = (fullJob?.team_members ?? [])
      .filter((tm) => !(tm.users?.name ?? '').trim())
      .map((tm) => tm.user_id)
    if (missing.length === 0) {
      setTeamMemberNameFallback(new Map())
      return
    }
    let cancelled = false
    void fetchUserNamesForIds(missing).then(({ data }) => {
      if (!cancelled) setTeamMemberNameFallback(data)
    })
    return () => {
      cancelled = true
    }
  }, [fullJob])

  const onJobLoadedRef = useRef(onJobLoaded)
  onJobLoadedRef.current = onJobLoaded
  /** True while **Check again** reads the lock and then the job (finding 12). */
  const [checkingLock, setCheckingLock] = useState(false)
  const loadDetail = useCallback(async () => {
    if (!open || !jobId) return
    const fetchId = ++detailFetchIdRef.current
    setLoading(true)
    setError(null)
    // Same-job refresh (every Edit/Bill autosave bumps externalRefreshKey):
    // keep the current data on screen while refetching. Clearing it here made
    // mapsAddressLine blip to '' and back, which revoked + refetched the
    // Street View image — the shared header band flashed on every autosave
    // (v2.1757). Only a job SWITCH clears, so a new id never shows the old
    // job's data.
    if (lastLoadedJobIdRef.current !== jobId) {
      setFullJob(null)
      setLimitedJob(null)
    }
    try {
      if (isStaffFullJobLedgerDetailRole(authRole)) {
        const data = await fetchJobWithDetailsById(jobId)
        if (fetchId !== detailFetchIdRef.current) return
        if (!data) {
          setError(JOB_NOT_FOUND_WORDS.line)
          setFullJob(null)
          setLimitedJob(null)
          lastLoadedJobIdRef.current = null
          return
        }
        setFullJob(data)
        onJobLoadedRef.current?.(data)
        lastLoadedJobIdRef.current = jobId
        return
      }
      const assigned = assignedJobsRows.find((j) => j.id === jobId)
      const ledger = await fetchLimitedLedgerRow(jobId)
      if (fetchId !== detailFetchIdRef.current) return
      const merged = mergeLimitedFromAssignedAndLedger(assigned, ledger)
      if (!merged) {
        setError(JOB_NOT_FOUND_WORDS.line)
        setFullJob(null)
        setLimitedJob(null)
        lastLoadedJobIdRef.current = null
        return
      }
      setLimitedJob(merged)
      lastLoadedJobIdRef.current = jobId
    } catch (e) {
      if (fetchId === detailFetchIdRef.current) {
        setError(formatErrorMessage(e))
      }
    } finally {
      if (fetchId === detailFetchIdRef.current) {
        setLoading(false)
      }
    }
  }, [open, jobId, authRole, assignedJobsRows])

  useEffect(() => {
    if (!open || !jobId) {
      detailFetchIdRef.current += 1
      lastLoadedJobIdRef.current = null
      setFullJob(null)
      setLimitedJob(null)
      setError(null)
      setLoading(false)
      return
    }
    void loadDetail()
    // externalRefreshKey: the Job window bumps it when the Edit/Bill tabs save,
    // so the read view never shows stale data after a tab switch.
  }, [open, jobId, loadDetail, externalRefreshKey])

  useEffect(() => {
    if (!open) setScheduleTimeSectionOpen(false)
  }, [open])

  useEffect(() => {
    setScheduleTimeSectionOpen(false)
  }, [jobId])

  useEffect(() => {
    setJobDetailScheduleSessionsFilter('')
  }, [jobId, open])

  useEffect(() => {
    if (!open) {
      setReportsModalOpen(false)
      setLeaveReportOpen(false)
    }
  }, [open])

  useEffect(() => {
    setReportsModalOpen(false)
  }, [jobId])

  const showWorkflowLink = !isSubcontractorLikeRole(authRole as UserRole) && authRole !== null

  const modalTitleParts = useMemo(() => {
    const data = fullJob ?? limitedJob
    if (data) return formatJobDetailModalTitleParts(data.hcp_number, data.job_name)
    if (error) return { num: null, name: 'Job Detail' }
    if (prefillRowLabel?.trim()) {
      const { hcp, jobName } = splitScheduleDetailRowLabel(prefillRowLabel)
      return formatJobDetailModalTitleParts(hcp === '—' ? '' : hcp, jobName)
    }
    return { num: null, name: 'Job Detail' }
  }, [fullJob, limitedJob, error, prefillRowLabel])
  /** Plain-text label for child dialogs (job calendar etc.). */
  const modalTitle = modalTitleParts.num
    ? `${modalTitleParts.num} · ${modalTitleParts.name}`
    : modalTitleParts.name

  /**
   * Job window (v2.1677): the display number for the trade pill — HCP first,
   * else C# (the app-wide precedence) — so the pill reads "961 PLUM" on every
   * tab even for Click-numbered jobs, whose title carries no number chip.
   */
  const paneJobNumber = useMemo(() => {
    const hcp = ((fullJob ?? limitedJob)?.hcp_number ?? '').trim()
    if (hcp) return hcp
    return (fullJob?.click_number ?? '').trim()
  }, [fullJob, limitedJob])
  // The job's number as the app shows it elsewhere, JP1077 (punch list #263 PR A): My email's line searches on it and names it.
  const { prefixMap: ledgerPrefixMap } = useLedgerDisplayPrefixes()
  const ledgerJobLabel = useMemo(
    () => (fullJob ? formatJobLedgerNumberLabel(resolveJobLedgerPrefix(fullJob.service_type_id, ledgerPrefixMap), fullJob.hcp_number, fullJob.click_number) : ''),
    [fullJob, ledgerPrefixMap],
  )
  // The numbers the job answered to before a combine (v2.6226): *also 550 · 543* beside the name, so an old HCP number is never lost.
  const priorWords = priorNumbersBare(fullJob?.prior_numbers)

  const mapsAddressLine = useMemo(() => {
    const fromJob = (fullJob ?? limitedJob)?.job_address?.trim()
    if (fromJob) return fromJob
    return (prefillAddress ?? '').trim()
  }, [fullJob, limitedJob, prefillAddress])

  const accountManDisplay = useMemo(() => {
    const data = fullJob ?? limitedJob
    if (!data) return null
    const name = fullJob?.account_manager?.name ?? limitedJob?.account_manager_name ?? null
    return buildAccountManDisplay({
      account_manager_user_id: data.account_manager_user_id ?? null,
      account_manager_relationship: data.account_manager_relationship ?? null,
      account_manager: { name },
    })
  }, [fullJob, limitedJob])

  const shareFields = useMemo<JobShareFields>(() => {
    const data = fullJob ?? limitedJob
    if (data) return { hcpNumber: data.hcp_number, jobName: data.job_name, jobAddress: mapsAddressLine || null }
    if (prefillRowLabel?.trim()) {
      const { hcp, jobName } = splitScheduleDetailRowLabel(prefillRowLabel)
      return { hcpNumber: hcp, jobName, jobAddress: mapsAddressLine || null }
    }
    return { hcpNumber: null, jobName: null, jobAddress: mapsAddressLine || null }
  }, [fullJob, limitedJob, prefillRowLabel, mapsAddressLine])

  const detailJob = useMemo(() => {
    if (loading || error) return null
    return (fullJob ?? limitedJob) ?? null
  }, [loading, error, fullJob, limitedJob])
  // Trips on this job (punch list #379, PR 6): for the office door, on a job in a development. A job with no development reads nothing.
  const jobTrips = useJobTrips({ jobId: open ? (jobId ?? null) : null, developmentId: detailJob?.development_id ?? null, address: mapsAddressLine || null, enabled: developmentDoorFor(authRole as UserRole | null) === 'office' })

  const showMaterialsCostSection = useMemo(
    () =>
      Boolean(
        open &&
          jobId &&
          canExpandJobDetailMaterials(authRole) &&
          (fullJob != null ||
            (limitedJob != null && (authRole === 'superintendent' || authRole === 'estimator'))),
      ),
    [open, jobId, authRole, fullJob, limitedJob],
  )

  const { loading: materialsSnapshotLoading, data: materialsSnapshot } = useJobMaterialsCostSnapshot(
    jobId,
    showMaterialsCostSection,
    materialsCostRefreshKey,
  )

  // Profit band (masters/devs): sub labor from the labor books, parts from the
  // materials snapshot's tally lines, revenue from the full job row.
  const showProfitSection = useMemo(
    () => Boolean(open && jobId && showJobDetailProfitSection(authRole) && fullJob != null),
    [open, jobId, authRole, fullJob],
  )
  const {
    loading: profitLaborLoading,
    data: profitLaborData,
    failed: profitLaborFailed,
  } = useJobDetailSubLaborCost(showProfitSection, fullJob?.id ?? null)
  // Team labor row on the cost block (v2.3178): dev / master / controller only —
  // the same wage gate as the chart's 👷 stream. Reloads with the edit form's
  // saves via materialsCostRefreshKey, like the parts snapshot.
  const showTeamLaborRow = useMemo(
    () => Boolean(showMaterialsCostSection && fullJob != null && showJobCostBreakdownTeamLabor(authRole)),
    [showMaterialsCostSection, fullJob, authRole],
  )
  const teamLaborRowState = useJobDetailTeamLabor(showTeamLaborRow, fullJob?.id ?? null, materialsCostRefreshKey)
  const profitSummary = useMemo(() => {
    if (!showProfitSection || fullJob == null || profitLaborData == null || materialsSnapshot == null) return null
    if (materialsSnapshot.tallyFetchFailed || materialsSnapshot.supplyInvoiceRpcFailed || materialsSnapshot.mercuryFetchFailed)
      return null
    return buildJobProfitSummary({
      revenue: fullJob.revenue != null ? Number(fullJob.revenue) : null,
      supplyInvoiceTotal: materialsSnapshot.supplyInvoiceTotal,
      cardChargesTotal: jobCardChargesCountedFromLines(materialsSnapshot.mercuryAllocLines, materialsSnapshot.cardExclusions),
      tallyPartsTotal: tallyPartsTotalFromLines(materialsSnapshot.tallyPartLines),
      // v2.6836: what a partner gave instead of money and the office put on this job counts with the other charges (punch list #301).
      otherChargesTotal:
        (fullJob.materials ?? []).reduce((s: number, m: { amount: number | string | null }) => s + (Number(m.amount) || 0), 0) +
        inKindCostTotal(materialsSnapshot.inKindLines ?? []),
      laborJobs: profitLaborData.laborJobs,
      mileageCost: profitLaborData.mileageCost,
      timePerMile: profitLaborData.timePerMile,
    })
  }, [showProfitSection, fullJob, profitLaborData, materialsSnapshot])
  // Pane mode (v2.3182): the Job tab shows ONE compact Costs card instead of the
  // parts accordions + Cost Timeline + Profit band it used to duplicate from
  // Bill; the detail lives on the window's Costs tab. Same data, same gates.
  const costsCardModel = useMemo(() => {
    if (!paneMode || !showMaterialsCostSection) return null
    const snap = materialsSnapshot
    const partsFailed = Boolean(snap && (snap.tallyFetchFailed || snap.supplyInvoiceRpcFailed || snap.mercuryFetchFailed))
    const partsTotal =
      snap && !partsFailed
        ? snap.supplyInvoiceTotal +
          jobCardChargesCountedFromLines(snap.mercuryAllocLines, snap.cardExclusions) +
          tallyPartsTotalFromLines(snap.tallyPartLines) +
          (fullJob?.materials ?? []).reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
        : null
    return buildJobCostsSummaryCard({
      partsTotal: materialsSnapshotLoading ? null : partsTotal,
      partsFailed,
      cardCostLines: snap?.cardCostLines,
      wageGated: showProfitSection
        ? {
            teamLabor: teamLaborRowState.row,
            teamLaborLoading: teamLaborRowState.loading,
            teamLaborFailed: teamLaborRowState.failed,
            profit: profitSummary,
            profitLoading: profitLaborLoading || materialsSnapshotLoading,
            profitFailed: profitLaborFailed || partsFailed,
          }
        : null,
    })
  }, [paneMode, showMaterialsCostSection, materialsSnapshot, materialsSnapshotLoading, fullJob?.materials, showProfitSection, teamLaborRowState, profitSummary, profitLaborLoading, profitLaborFailed])

  // Punch list #355, PR B (v2.7278): on a phone the Job tab reads Where · Photos · Who · What's happening · the thread,
  // the rest under More on this job in folds the phone remembers; Next on site reads the blocks, so the read is on.
  const [phoneFolds, setPhoneFolds] = useState<Set<PhoneFoldKey>>(() => readPhoneFolds())
  const togglePhoneFold = (key: PhoneFoldKey) =>
    setPhoneFolds((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      keepPhoneFolds(next)
      return next
    })
  // The width hook sits here (moved up in v2.7278) so the schedule read below can read it on a phone's pane.
  const narrowViewport = useNarrowViewport640()
  // `phonePane` is defined further down; the same test here, so the blocks read on a phone's pane.
  const scheduleSessionsEnabled = Boolean(open && jobId && fullJob && (scheduleTimeSectionOpen || (paneMode && narrowViewport)))
  const {
    loading: scheduleSessionsLoading,
    error: scheduleSessionsError,
    scheduleBlocks: detailScheduleBlocks,
    clockSessions: detailClockSessions,
    scheduleTruncated: detailScheduleTruncated,
    sessionsTruncated: detailSessionsTruncated,
  } = useJobDetailScheduleAndSessions(open, jobId ?? null, scheduleSessionsEnabled)

  const clockSessionBoundsEnabled = Boolean(open && jobId && fullJob)
  const { bounds: clockSessionBounds } = useJobClockSessionBounds(
    open,
    jobId ?? null,
    clockSessionBoundsEnabled,
    materialsCostRefreshKey,
  )
  const jobStartParts = useMemo(
    () => formatClockSessionTimestampPartsChicago(clockSessionBounds.firstClockedInAt),
    [clockSessionBounds.firstClockedInAt],
  )
  const lastWorkParts = useMemo(
    () => formatClockSessionTimestampPartsChicago(clockSessionBounds.lastClockedOutAt),
    [clockSessionBounds.lastClockedOutAt],
  )

  const fullJobRecordedBilling = useMemo(
    () => (fullJob ? deriveRecordedBillingActivityDetail(fullJob) : null),
    [fullJob],
  )

  // Punch list #30, PR 2b: the tabbed window on a phone — status chip in the title, the three
  // tiles under the customer, the street view folded behind a link, Arrived / Leaving to the crew.
  const phonePane = paneMode && narrowViewport
  // Punch list #355 D (v2.7281): on a phone, every tab but Job draws the band as the Street View banner alone, 90 px;
  // Paint a map, the photo banner and the checklist strip stay on the Job tab's Where and Photos.
  const bandSlim = phonePane && paneBodyHidden
  // Punch list #189, PR 4: the crew's plain window on a phone — the dialog becomes a column whose
  // body scrolls under a bar (Arrived or Leaving · Leave report · Note). In either window on a phone
  // the composer's Arrived / Leaving chips move onto the bar (the tabbed window's, for a viewer on
  // the crew) and Note opens the composer as a sheet over the keyboard.
  const phoneCrewBar = !paneMode && narrowViewport
  // Punch list #355, direction C, the crew half (v2.7355): the plain window on a phone reads in PR B's order. The name
  // first with the status and ⋯ over ✕, then Where · Photos · Who · What's happening, the rest folded under More on this
  // job. `phoneShape` is either window on a phone; `phoneCrew` is the plain one.
  const phoneCrew = phoneCrewBar
  const phoneShape = phonePane || phoneCrew
  const [crewFoldsOpen, setCrewFoldsOpen] = useState<Set<CrewFoldKey>>(() => readCrewFolds())
  const toggleCrewFold = (key: CrewFoldKey) =>
    setCrewFoldsOpen((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      keepCrewFolds(next)
      return next
    })
  const [crewSheetOpen, setCrewSheetOpen] = useState(false)
  // Today's work (v2.7376): the Plans fold's words, from the section's own read, and a count a landed report bumps.
  const [crewPlansWords, setCrewPlansWords] = useState('')
  const [crewStageRev, setCrewStageRev] = useState(0)
  // A subcontractor's window (v2.7380, Taunya's "Our lead's"): who runs the job for us, with their number, stands
  // where the customer's number and email were, on a phone and on a desk. The office's number stands in for a lead
  // with none on file. Never in pane mode: a sub does not open the tabbed window.
  const forSub = !paneMode && showsOurLead(authRole)
  const jobLead = useJobLeadContact(jobId, forSub && open)
  const officePhone = useFirstAssistantDispatchPhone(forSub && open)
  const ourLead: OurLeadWords | null | undefined = !forSub ? undefined : jobLead.loaded ? ourLeadWords(jobLead.lead, officePhone?.display ?? null) : null
  // Your pay (v2.7399, Taunya's "Draw it now"): what is open on the sub's own sheets on this job, by the portal's own
  // kernel. Null until the read answers, when it cannot be read, and for an account that is no one on the roster.
  const mySubPay = useMySubPay(jobId, forSub && open)
  const subPay = mySubPay?.onRoster ? { words: subPayWords(mySubPay), portalUrl: mySubPay.portalUrl } : null
  const [noteSheetOpen, setNoteSheetOpen] = useState(false)
  /** Notes the sheet has saved since the pane opened (finding 537): the tabbed window reads it through its bar. */
  const [noteSheetSaves, setNoteSheetSaves] = useState(0)
  const jobDetailDateBandStyle = useMemo(
    (): CSSProperties =>
      narrowViewport
        ? {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.65rem',
          }
        : {
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '0.5rem',
            justifyItems: 'center',
            marginBottom: '0.65rem',
          },
    [narrowViewport],
  )

  const jobDetailStatusRowStyle = useMemo(
    (): CSSProperties => ({
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      marginBottom: '0.65rem',
    }),
    [],
  )

  const topBandLeftActive = Boolean(mapsAddressLine || scheduleContext)
  const showTopBand = topBandLeftActive || Boolean(detailJob)

  useEffect(() => {
    let cancelled = false

    const revokeBlobUrl = () => {
      if (streetViewBlobUrlRef.current) {
        URL.revokeObjectURL(streetViewBlobUrlRef.current)
        streetViewBlobUrlRef.current = null
      }
    }

    if (!open || !mapsAddressLine.trim()) {
      revokeBlobUrl()
      setStreetViewImgUrl(null)
      setStreetViewLatLng(null)
      setStreetViewLoading(false)
      return () => {
        cancelled = true
      }
    }

    revokeBlobUrl()
    setStreetViewImgUrl(null)
    setStreetViewLatLng(null)
    setStreetViewLoading(true)

    ;(async () => {
      try {
        const meta = await fetchStreetViewMeta(mapsAddressLine)
        if (cancelled) return
        if (!meta) {
          setStreetViewLatLng(null)
          setStreetViewImgUrl(null)
          setStreetViewLoading(false)
          return
        }
        setStreetViewLatLng(meta)
        const blob = await fetchStreetViewImageBlob(mapsAddressLine)
        if (cancelled) return
        const url = URL.createObjectURL(blob)
        streetViewBlobUrlRef.current = url
        setStreetViewImgUrl(url)
      } catch {
        if (!cancelled) {
          revokeBlobUrl()
          setStreetViewImgUrl(null)
          setStreetViewLatLng(null)
        }
      } finally {
        if (!cancelled) setStreetViewLoading(false)
      }
    })()

    return () => {
      cancelled = true
      revokeBlobUrl()
    }
  }, [open, mapsAddressLine])

  const openMapsAddress = () => {
    if (!mapsAddressLine) return
    openInExternalBrowser(googleMapsSearchUrlForAddress(mapsAddressLine))
  }

  const openStreetView = () => {
    if (!mapsAddressLine) return
    if (streetViewLatLng) {
      openInExternalBrowser(googleStreetViewPanoUrl(streetViewLatLng.lat, streetViewLatLng.lng))
      return
    }
    openInExternalBrowser(googleMapsSearchUrlForAddress(mapsAddressLine))
  }

  const { user: authUser, profileName, role: viewerAuthRole } = useAuth()
  /** v2.3615: the Their journey door starts closed; its loader runs only when opened. */
  const [theirJourneyOpen, setTheirJourneyOpen] = useState(false)
  // Share with supply house (v2.1605): office roles only; needs the full job.
  const canShareSupplyHouse =
    viewerAuthRole === 'dev' || viewerAuthRole === 'master_technician' || viewerAuthRole === 'assistant' || viewerAuthRole === 'controller'
  const [supplyHouseShareOpen, setSupplyHouseShareOpen] = useState(false)
  // Job-account share records for the header icon (teal once a packet is on
  // file); re-read when the share modal closes — a send may have been logged.
  const [jobAccountSharesKey, setJobAccountSharesKey] = useState(0)
  const { shares: jobAccountShares } = useJobAccountShares(jobId, canShareSupplyHouse && Boolean(fullJob), jobAccountSharesKey)
  // Job accounts at the counter (v2.3424): the strip on the Job tab; the icon is teal once any account is open too.
  const jobAccountStripIds = useMemo(() => (jobId ? [jobId] : []), [jobId])
  const jobAccountStrips = useJobAccountStrips(jobAccountStripIds, Boolean(fullJob ?? limitedJob), jobAccountSharesKey)
  const jobAccountStripEntries = jobId ? jobAccountStrips.byJob.get(jobId) : undefined
  const jobAccountOnFile = (jobAccountShares?.length ?? 0) > 0 || stripHasOpen(jobAccountStripEntries ?? [])
  // One-shot auto-open from the Dispatch inbox's find-owner action (v2.1610):
  // waits for the full job (the share modal needs it), fires once.
  const supplyShareAutoOpenedRef = useRef(false)
  useEffect(() => {
    if (!autoOpenSupplyHouseShare || supplyShareAutoOpenedRef.current) return
    if (!fullJob || !canShareSupplyHouse) return
    supplyShareAutoOpenedRef.current = true
    setSupplyHouseShareOpen(true)
  }, [autoOpenSupplyHouseShare, fullJob, canShareSupplyHouse])
  const { showToast } = useToastContext()
  const checklistAddModal = useChecklistAddModal()
  /** Header send-as-task (v2.1529): same preset as the Pipeline row quick action. */
  const sendJobAsTaskReady = Boolean(jobId && (fullJob ?? limitedJob))
  const openSendJobAsTask = () => {
    // Until the record lands the header only knows "Job Detail" — sending then
    // would put that on the bar (and, before v2.3751, in the token).
    if (!sendJobAsTaskReady || !jobId) return
    checklistAddModal?.openAddModal({
      preset: checklistJobModalPreset(
        {
          id: jobId,
          hcp_number: fullJob?.hcp_number ?? limitedJob?.hcp_number,
          click_number: fullJob?.click_number,
          job_name: fullJob?.job_name ?? limitedJob?.job_name ?? modalTitleParts.name,
          job_address: fullJob?.job_address ?? limitedJob?.job_address,
          serviceTypeName: fullJob?.serviceType?.name ?? limitedJob?.service_type_name,
          customerName: fullJob?.customer_name ?? limitedJob?.customer_name,
          gcName: fullJob?.gcCustomer?.name ?? limitedJob?.gc_customer_name,
        },
        window.location.origin
      ),
    })
  }
  /** Add-link modal for the grey Customer Files / Photos icons (office roles only). */
  const [addLinkTarget, setAddLinkTarget] = useState<JobDetailAddLinkTarget | null>(null)
  const [addLinkUrl, setAddLinkUrl] = useState('')
  const [addLinkSaving, setAddLinkSaving] = useState(false)
  const canEditJobLinks = authRole !== null && !isSubcontractorLikeRole(authRole as UserRole)
  /** Photos add-modal's "(Customer)" fallback: a second Add-Customer-Files dialog stacked above it. */
  const [stackedAddFilesOpen, setStackedAddFilesOpen] = useState(false)
  const [stackedFilesUrl, setStackedFilesUrl] = useState('')
  const [stackedFilesSaving, setStackedFilesSaving] = useState(false)
  const saveStackedFilesLink = async () => {
    if (!jobId) return
    const url = stackedFilesUrl.trim()
    if (!/^https?:\/\/\S+$/i.test(url)) {
      showToast('Enter a full link starting with http:// or https://', 'error')
      return
    }
    setStackedFilesSaving(true)
    try {
      await withSupabaseRetry(
        async () => supabase.from('jobs_ledger').update({ google_drive_link: url }).eq('id', jobId),
        'save customer files link from stacked Job Detail dialog',
      )
      showToast('Customer Files link saved.', 'success')
      setStackedAddFilesOpen(false)
      setStackedFilesUrl('')
      void loadDetail()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save the link'), 'error')
    } finally {
      setStackedFilesSaving(false)
    }
  }
  const saveAddLink = async () => {
    if (!jobId || !addLinkTarget) return
    const url = addLinkUrl.trim()
    if (!/^https?:\/\/\S+$/i.test(url)) {
      showToast('Enter a full link starting with http:// or https://', 'error')
      return
    }
    setAddLinkSaving(true)
    try {
      await withSupabaseRetry(
        async () => supabase.from('jobs_ledger').update({ [addLinkTarget.field]: url }).eq('id', jobId),
        'save job link from Job Detail',
      )
      showToast(`${addLinkTarget.label} link saved.`, 'success')
      setAddLinkTarget(null)
      setAddLinkUrl('')
      void loadDetail()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save the link'), 'error')
    } finally {
      setAddLinkSaving(false)
    }
  }
  const threadNotes = useJobThreadNotesForModal(open ? jobId : null, open, {
    authUserId: authUser?.id,
    showToast,
    authorDisplayName: authUser?.id ? profileName : undefined,
  })
  // A change on this job the reader was told of (punch list #494, PR 3): their own receipts. One not yet seen is held
  // at the top of What's happening until I saw it, and every one is a line of the thread at the time they were told.
  const myChanges = useMyJobChanges(authUser?.id, open ? jobId : null, open)
  const heldChanges = useMemo(() => heldChangeLines(myChanges.receipts, authUser?.id, jobId, new Date().toISOString()), [myChanges.receipts, authUser?.id, jobId])
  const threadActivity = useMemo(() => {
    const changes = changeThreadItems(changeThreadLines(myChanges.receipts, authUser?.id, jobId))
    return changes.length > 0 ? sortJobThreadActivity([...threadNotes.activity, ...changes]) : threadNotes.activity
  }, [myChanges.receipts, authUser?.id, jobId, threadNotes.activity])
  const sawChange = (receiptId: string) => {
    void myChanges.sawIt(receiptId).then((why) => {
      if (why) showToast(why, 'error')
    })
  }
  const heldChangeRows = heldChanges.length > 0 ? <JobChangeHeldRows lines={heldChanges} savingId={myChanges.savingId} onSawIt={sawChange} /> : null
  // The tech's door to the customer (v2.5527): the job's lines with them beside the notes, under a Customer pill.
  const readsCustomerLines = open && readsCustomerLinesInJobUpdates(viewerAuthRole)
  const jobForLines = fullJob ?? limitedJob
  const jobMessages = useJobMessages(
    readsCustomerLines && jobId && jobForLines ? { id: jobId, status: jobForLines.status ?? null, createdAt: fullJob?.created_at ?? null } : null,
  )
  const customerLines = useMemo(
    () => (!readsCustomerLines ? undefined : jobForLines && jobMessages ? customerLinesForJobUpdates(jobMessages) : null),
    [readsCustomerLines, jobForLines, jobMessages],
  )
  // Where it stands with the customer (punch list #186, item 2A, v2.5895): the office's card at the top of the Job tab,
  // built from the job's lines, their written promise and what we owe; Keep as a note is its one write.
  const summaryOffered = open && jobBoxOffered(authRole as UserRole | null) && Boolean((fullJob?.customer_name ?? '').trim())
  const summaryRead = useJobThreadSummary(
    summaryOffered && jobId && fullJob ? { id: jobId, status: fullJob.status ?? null, createdAt: fullJob.created_at ?? null, customerId: fullJob.customer_id ?? null } : null,
  )
  const summaryCustomerName = (fullJob?.customer_name ?? '').trim()
  const summary = useMemo(
    () =>
      summaryRead.facts && fullJob
        ? buildThreadSummary({
            customer: { name: summaryCustomerName },
            job: { status: fullJob.status ?? null, pctComplete: fullJob.pct_complete ?? null },
            lines: summaryRead.facts.lines,
            eventCount: threadNotes.activity.length,
            owed: summaryRead.facts.owed,
            promises: summaryRead.facts.promises,
            people: summaryRead.facts.people,
            nowIso: summaryRead.facts.readAtIso,
            todayYmd: summaryRead.facts.todayYmd,
          })
        : null,
    [summaryRead.facts, fullJob, summaryCustomerName, threadNotes.activity.length],
  )
  const [summaryKeeping, setSummaryKeeping] = useState(false)
  const [summaryKeptFor, setSummaryKeptFor] = useState<string | null>(null)
  const keepSummary = useCallback(async () => {
    if (!summary) return
    setSummaryKeeping(true)
    try {
      const posted = await threadNotes.submitNoteWithBody(summary.noteBody, 'draft', { typed: false })
      if (posted) setSummaryKeptFor(summary.stamp)
    } finally {
      setSummaryKeeping(false)
    }
  }, [summary, threadNotes])
  const { requestOpenUpdateFocus, requestOnMyWay } = useUpdateFocusOpenerBridge()
  // Arrived / Leaving: one pair of handlers for the composer's chips (desktop) and the phone bar.
  // Leaving stamps the note, then opens the On my way sheet for the day's next job when Job Mode's card is mounted and
  // the day has one (punch list #189, decision 6, 2026-10-29), else Update Focus as before (v2.1640). Both stand above
  // this window: the sheet at 1100, Update Focus and Clock In at 1020.
  const stampArrived = () => void threadNotes.submitStamp('arrived')
  const stampLeaving = () => {
    void (async () => {
      const ok = await threadNotes.submitStamp('leaving')
      if (!ok) return
      if (!requestOnMyWay()) requestOpenUpdateFocus()
    })()
  }
  const stampsOffered = !paneMode || viewerOnCrew(authUser?.id, (fullJob?.team_members ?? []).map((tm) => tm.user_id), threadNotes.scheduleAssigneeIds)
  // The one stamp a phone bar offers, in either window: the plain window's crew bar, or the tabbed
  // window's bar for a viewer on the crew. Gated on the loaded row, not `detailJob`, which is null
  // through every reload: the bar must not blink.
  const stampDue = useMemo((): JobThreadStampKind | null => {
    if (!narrowViewport || !jobForLines || !threadNotes.canPost || !stampsOffered) return null
    const notes = threadNotes.activity.flatMap((i) => (i.kind === 'note' ? [{ body: i.note.body, created_at: i.note.created_at, authorName: i.note.author?.name ?? null }] : []))
    const clockSessions = threadNotes.activity.flatMap((i) => (i.kind === 'clock_session' ? [i.clock] : []))
    return crewStampOffer({ viewerName: profileName, notes, clockSessions, todayYmd: todayYmdInAppTz() })
  }, [narrowViewport, jobForLines, threadNotes.activity, threadNotes.canPost, stampsOffered, profileName])
  const crewBar = useMemo(
    () => (phoneCrewBar && jobForLines ? crewJobWindowBar({ stamp: stampDue, canLeaveReport: canLeaveJobFieldReport(authRole), canNote: threadNotes.canPost }) : []),
    [phoneCrewBar, jobForLines, stampDue, authRole, threadNotes.canPost],
  )
  const onCrewBarPress = (key: JobWindowBarKey) => {
    if (key === 'arrived') stampArrived()
    else if (key === 'leaving') stampLeaving()
    else if (key === 'report') setLeaveReportOpen(true)
    else if (key === 'note' && threadNotes.canPost) setNoteSheetOpen(true)
  }
  // The tabbed window's bar sits outside this pane, so the pane hands it the stamp and one press
  // that answers Arrived, Leaving and Note here: the same handlers, the composer's own draft. A
  // direct call, not the compose event's 50 ms timer, so the sheet's box is focused inside the
  // press and a phone raises its keyboard. The press reads the newest handlers through a ref, so
  // the window hears again only when the stamp changes.
  const paneBarPressRef = useRef(onCrewBarPress)
  paneBarPressRef.current = onCrewBarPress
  const paneBarPress = useCallback((key: JobPanePhoneBarKey) => paneBarPressRef.current(key), [])
  useEffect(() => {
    if (!paneMode || !onPhoneBarChange) return
    onPhoneBarChange(phonePane ? { stamp: stampDue, press: paneBarPress, noteOpen: noteSheetOpen, noteSaves: noteSheetSaves } : null)
  }, [paneMode, phonePane, stampDue, onPhoneBarChange, paneBarPress, noteSheetOpen, noteSheetSaves])
  useEffect(() => {
    if (!paneMode || !onPhoneBarChange) return
    return () => onPhoneBarChange(null)
  }, [paneMode, onPhoneBarChange])

  // Stages "% complete" flow, transplanted from the Jobs Stages activity panel:
  // same roles, same note-plus-pct write (replaces the old Completeness card).
  const canEditJobPctComplete = useMemo(
    () =>
      authRole === 'dev' ||
      authRole === 'master_technician' ||
      isAssistantLike(authRole) ||
      authRole === 'primary',
    [authRole],
  )
  const [pctSaving, setPctSaving] = useState(false)
  const commitPctWithNote = useCallback(
    async (value: number, note: string) => {
      if (!jobId) return
      setPctSaving(true)
      try {
        const posted = await threadNotes.submitNoteWithBody(composePctCompleteNoteBody(value, note), 'draft', { typed: false })
        if (!posted) return
        const { error: err } = await supabase.from('jobs_ledger').update({ pct_complete: value }).eq('id', jobId)
        if (err) throw err
        showToast(`Set to ${value}% complete`, 'success')
        void loadDetail()
      } catch (e: unknown) {
        showToast(formatErrorMessage(e, 'Failed to update % complete'), 'error')
      } finally {
        setPctSaving(false)
      }
    },
    [jobId, threadNotes, showToast, loadDetail],
  )

  const navigate = useNavigate()
  const { pathname } = useLocation()
  // The customer's door (v2.5629): the header's bubble opens the customer's sheet over the window; Open their thread closes the window first, as the bubble's own press did.
  const [customerDoorOpen, setCustomerDoorOpen] = useState(false)
  /** The kind the sheet opens on (#125 PR 7): Email from the ✉️ chip; the bubble leaves it to the sheet. */
  const [customerDoorKind, setCustomerDoorKind] = useState<'text' | 'email' | undefined>(undefined)
  // Mirrors Jobs.tsx canOpenJobScheduleModal — the roles that can use the Dispatch job-week grid.
  const showWeekDispatchButton =
    Boolean(jobId) &&
    Boolean(fullJob) &&
    (authRole === 'dev' ||
      authRole === 'master_technician' ||
      isAssistantLike(authRole) ||
      authRole === 'superintendent')

  const handleOpenWeekDispatch = (selectedYmd?: string | null) => {
    if (!jobId) return
    const week = (selectedYmd ? companyWeekStartSundayContaining(selectedYmd) : null) ?? getDefaultWeekRange().start
    onClose()
    navigate(scheduleDispatchWeekUrl(jobId, week))
  }

  // Header calendar icon → Job Calendar modal; its Schedule… opens ScheduleJobModal on the picked day.
  const [jobCalendarOpen, setJobCalendarOpen] = useState(false)
  const [detailScheduleModalOpen, setDetailScheduleModalOpen] = useState(false)
  const [detailScheduleInitialDate, setDetailScheduleInitialDate] = useState<string | null>(null)

  // v2.1104: Escape closes Job Detail — but never underneath a stacked overlay
  // (each satellite is gated by its open flag below; JobCalendarModal, the
  // paid-email modal and the add-link dialog close themselves on Esc, the rest
  // keep their ✕). v2.3839 adds the add-link dialog, the supply-house packet and
  // the job-account sheets, which Escape used to close Job Detail underneath.
  const [jobAccountSheetOpen, setJobAccountSheetOpen] = useState(false)
  /** The phone's photo banner (punch list #355): Add a photo opens the job's photos window; the strip reads again when it closes. */
  const [photosWindowOpen, setPhotosWindowOpen] = useState(false)
  const [photosRev, setPhotosRev] = useState(0)
  /** Make change order (v2.4057, Write up a change until v2.7271): the header icon opens the Quick Estimate wizard on this job. */
  const writeUpChangeDoor = useQuickEstimateDoor(authUser?.id, viewerAuthRole)
  const [writeUpChangeOpen, setWriteUpChangeOpen] = useState(false)
  const detailEscBlocked =
    writeUpChangeOpen ||
    paidEmailModalOpen ||
    reportsModalOpen ||
    leaveReportOpen ||
    noteSheetOpen ||
    jobCalendarOpen ||
    detailScheduleModalOpen ||
    stackedAddFilesOpen ||
    addLinkTarget != null ||
    supplyHouseShareOpen ||
    jobAccountSheetOpen ||
    photosWindowOpen
  useEffect(() => {
    // Pane mode: the Job window (or the embedded form's own listener) owns
    // Escape — a second listener here would double-close and skip the flush.
    if (!open || detailEscBlocked || paneMode) return
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented) return
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, detailEscBlocked, onClose, paneMode])

  // Pane mode: report the stacked-overlay state up so the window's Escape owner
  // (the embedded form) never closes the window underneath Reports / Calendar /
  // Schedule / paid-email / Add-files.
  useEffect(() => {
    if (!paneMode || !onEscBlockedChange) return
    onEscBlockedChange(detailEscBlocked)
    return () => onEscBlockedChange(false)
  }, [paneMode, onEscBlockedChange, detailEscBlocked])

  const jobFormModal = useJobFormModal()
  const showEditJobButton =
    // Pane mode: no ⚙ — the window's Edit tab replaced it (v2.1677).
    !paneMode &&
    Boolean(jobFormModal) &&
    !loading &&
    !error &&
    Boolean(jobId) &&
    // Only roles that get the tabbed window can edit (v2.2848): for anyone else
    // the ⚙ would route through the bridge straight back to this read pane.
    resolveJobWindowMode(authRole) === 'window'

  const handleEditJobClick = () => {
    if (!jobId || resolveJobWindowMode(authRole) !== 'window') return
    if (!jobFormModal) return
    jobFormModal.openEditJob(jobId, {
      ...(fullJob ? { initialJob: fullJob } : {}),
      onSaved: () => {
        setMaterialsCostRefreshKey((k) => k + 1)
        void loadDetail()
        onEditJobSaved?.()
      },
    })
    // Edit Job replaces (not stacks on) Job Detail: closing/saving Edit lands on
    // whatever was under Job Detail (e.g. the Add-job picker); its own "job
    // detail" footer button reopens Job Detail via the opener bridge.
    onClose()
  }

  const headerTradePill = useMemo(() => {
    if (fullJob) return buildServiceTypeTradePill(fullJob.serviceType?.name)
    if (limitedJob) return buildServiceTypeTradePill(limitedJob.service_type_name)
    return null
  }, [fullJob, limitedJob])

  const headerTradePillTitleText = useMemo(() => {
    if (fullJob?.serviceType?.name?.trim()) return fullJob.serviceType.name.trim()
    if (!fullJob && limitedJob?.service_type_name?.trim()) return limitedJob.service_type_name.trim()
    return undefined
  }, [fullJob, limitedJob])

  // Subcontractor-like roles have no /jobs access — the pill stays a plain badge for them.
  const tradePillOpensStages = Boolean(jobId) && !isSubcontractorLikeRole(authRole as UserRole) && authRole !== null

  const handleTradePillClick = () => {
    if (!jobId) return
    onClose()
    navigate(`/jobs?tab=stages&stagesJob=${encodeURIComponent(jobId)}`)
  }

  const showDetailHeaderRightCluster = headerTradePill != null || showEditJobButton || showWeekDispatchButton

  // Punch list #355 (v2.7271): on a phone the window's ⋯ sheet holds the icon row's doors. The pane says which are
  // open for this viewer and job and answers the press with the same handlers and satellite states the icons use,
  // read through a ref so the window hears again only when a door opens or closes.
  const shareJob = useShareJob()
  const sheetPressRef = useRef<(key: JobPanePhoneDoorKey) => void>(() => {})
  sheetPressRef.current = (key) => {
    if (key === 'share') {
      if (jobId) void shareJob(jobId, shareFields)
    } else if (key === 'calendar') setJobCalendarOpen(true)
    else if (key === 'account') setSupplyHouseShareOpen(true)
    else if (key === 'money') {
      if (jobId) {
        onClose()
        navigate(moneyStoryHref(jobId))
      }
    } else if (key === 'paid') setPaidEmailModalOpen(true)
    else if (key === 'task') openSendJobAsTask()
    else if (key === 'change') setWriteUpChangeOpen(true)
  }
  const sheetPress = useCallback((key: JobPanePhoneDoorKey) => sheetPressRef.current(key), [])
  const accountQuiet = useMemo(
    () =>
      accountQuietWords(
        [...(jobAccountShares ?? [])]
          .sort((a, b) => (a.sent_at < b.sent_at ? 1 : -1))
          .map((r) => ({ house: jobAccountHouseShortName(r), day: new Date(r.sent_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) })),
      ),
    [jobAccountShares],
  )
  const canMoneyStory = Boolean(jobId) && canOpenMoneyStory(viewerAuthRole)
  const canPaidEmail = showDetailHeaderRightCluster && isOfficeRole(authRole) && Boolean(jobId)
  const canCalendar = showDetailHeaderRightCluster && showWeekDispatchButton
  const canChange = Boolean(writeUpChangeDoor && jobId)
  const canAccount = canShareSupplyHouse && Boolean(fullJob)
  const canTask = showWorkflowLink && Boolean(jobId)
  const sheetDoors = useMemo<JobWindowSheetDoors>(
    () => ({ share: Boolean(jobId), calendar: canCalendar, nextBlock: null, account: canAccount, accountQuiet, money: canMoneyStory, paid: canPaidEmail, task: canTask, taskReady: sendJobAsTaskReady, change: canChange }),
    [jobId, canCalendar, canAccount, accountQuiet, canMoneyStory, canPaidEmail, canTask, sendJobAsTaskReady, canChange],
  )
  const tradeLabel = headerTradePill?.label ?? null
  useEffect(() => {
    if (!paneMode || !onPhoneDoorsChange) return
    onPhoneDoorsChange(phonePane ? { doors: sheetDoors, trade: tradeLabel, press: sheetPress } : null)
  }, [paneMode, phonePane, sheetDoors, tradeLabel, onPhoneDoorsChange, sheetPress])
  useEffect(() => {
    if (!paneMode || !onPhoneDoorsChange) return
    return () => onPhoneDoorsChange(null)
  }, [paneMode, onPhoneDoorsChange])

  useBodyScrollLock(open && narrowViewport)

  // The crew's window on a phone: every press under 40 px in the body gets the unseen 44 px pad the tabbed window's
  // body has (v2.7309), marked by `watchSmallPresses` and drawn by the rule beside the body; nothing moves.
  const crewBodyRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open || !phoneCrew) return
    const body = crewBodyRef.current
    if (!body) return
    return watchSmallPresses(body)
  }, [open, phoneCrew])

  // A feed inside a fold is laid out hidden, so its own jump to the newest entry lands nowhere: when the fold opens,
  // on either window's phone, the list goes to its newest entry, as it does on a desk.
  const notesFoldOpen = phoneCrew ? crewFoldsOpen.has('notes') : phonePane && phoneFolds.has('activity')
  const notesLoading = threadNotes.loading
  useEffect(() => {
    if (!open || !notesFoldOpen || notesLoading) return
    const frame = requestAnimationFrame(() => {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-phone-fold] [data-activity-scroll]'))) el.scrollTop = el.scrollHeight
    })
    return () => cancelAnimationFrame(frame)
  }, [open, notesFoldOpen, notesLoading])

  if (!open) return null

  // v2.3615: Their journey — the What-customers-see strips for this job's customer, narrowed to this job. Office roles
  // only; reads only; collapsed until opened so the window does not pay the loader's fan-out on every open. On a phone
  // it is the last fold under More on this job (punch list #355, PR B).
  const theirJourney =
    jobId && canSeeWhatCustomersSee(viewerAuthRole) && detailJob?.customer_name && ('customer_id' in detailJob ? detailJob.customer_id : null) ? (
          <div
            style={{ marginTop: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}
            data-testid="job-their-journey"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            role="presentation"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 11px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-strong)' }}>
              <button
                type="button"
                onClick={() => setTheirJourneyOpen((v) => !v)}
                aria-expanded={theirJourneyOpen}
                style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <span aria-hidden>{theirJourneyOpen ? '\u25BC' : '\u25B6'}</span>
                Their journey
              </button>
              <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>what {detailJob.customer_name} was sent, opened, signed and paid on this job</span>
              <Link
                to={`/customers/${'customer_id' in detailJob ? detailJob.customer_id : ''}`}
                style={{ marginLeft: 'auto', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-link)', textDecoration: 'none' }}
              >
                Every job →
              </Link>
            </div>
            {theirJourneyOpen ? (
              <div style={{ padding: '0 11px', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                <PersonJourneyStrips
                  subject={{ kind: 'customer', id: ('customer_id' in detailJob ? detailJob.customer_id : null) ?? '', name: detailJob.customer_name }}
                  jobId={jobId}
                  compact
                />
              </div>
            ) : null}
          </div>
        ) : null

  /** A fold under More on this job on a phone; the node itself on a desk. */
  const fold = (key: PhoneFoldKey, node: ReactNode, count?: string): ReactNode => {
    if (!phonePane) return node
    if (node == null) return null
    const title = PHONE_FOLDS.find((f) => f.key === key)?.title ?? key
    return (
      <PhoneFold key={key} title={title} count={count} open={phoneFolds.has(key)} onToggle={() => togglePhoneFold(key)}>
        {node}
      </PhoneFold>
    )
  }

  // Punch list #355 (v2.7271): on a phone the three tiles are one line ending in the bar's money verb, and the job
  // accounts one line ending in Add job account; a tap on the row opens the Bill tab. Both sit in the Money fold (PR B).
  const phoneMoneyLine =
    phonePane && fullJob && showJobDetailJobTotal(authRole)
      ? (() => {
              const line = jobWindowMoneyLine(buildEditJobBillingBar({ total: Number(fullJob.revenue ?? 0), payments: fullJob.payments ?? [], invoices: fullJob.invoices ?? [] }), phoneVerb)
              return (
                <div data-testid="job-window-money-line" style={phoneLineRow}>
                  <button type="button" onClick={() => onRequestTab?.('bill')} aria-label="Money: open the Bill tab" style={phoneLineDoor}>
                    <span style={phoneLineLabel}>Money</span>
                    <span style={phoneLineText}>{line.text}{line.act ? '.' : ''}</span>
                  </button>
                  {line.act && onPhoneVerb ? (
                    <button type="button" onClick={onPhoneVerb} style={phoneLineAct}>
                      {line.act}
                    </button>
                  ) : null}
                </div>
              )
        })()
      : null
  const phoneAccountsLine =
    jobId && phonePane && canShareSupplyHouse && fullJob ? (
              <div data-testid="job-window-accounts-line" style={phoneLineRow}>
                <span style={phoneLineLabel}>Job accounts</span>
                {jobAccountStripEntries && jobAccountStripEntries.length > 0 ? (
                  <JobAccountsStrip jobId={jobId} jobLabel={modalTitle} jobAddress={mapsAddressLine || null} entries={jobAccountStripEntries} onChanged={jobAccountStrips.reload} onSheetOpenChange={setJobAccountSheetOpen} compact />
                ) : (
                  <span style={phoneLineText}>{jobAccountsLine([], true).text}.</span>
                )}
                <button type="button" onClick={() => setSupplyHouseShareOpen(true)} style={phoneLineAct}>
                  {jobAccountsLine((jobAccountStripEntries ?? []).map((e) => ({ houseName: e.houseName, stateWord: stripStateWord(e.state) })), true).act}
                </button>
              </div>
    ) : null

  // The crew's window on a phone (punch list #355, the crew half): the title's words, the ⋯ rows, and the newest note.
  const crewStatus = phoneCrew && limitedJob?.status ? (JOB_STEPPER_LABELS[limitedJob.status as JobStepperStatus] ?? limitedJob.status) : null
  const crewQuiet = phoneCrew ? crewQuietLine({ number: modalTitleParts.num, customer: detailJob?.customer_name }) : []
  const crewRows = phoneCrew ? crewSheetRows(sheetDoors) : []
  const crewLastNote = phoneCrew
    ? lastNoteWords(
        threadNotes.activity.flatMap((item): CrewNoteSource[] =>
          item.kind === 'note'
            ? [{ kind: 'note', body: item.note.body, author: item.note.author?.name ?? null, at: item.note.created_at }]
            : item.kind === 'report'
              ? [{ kind: 'report', template: item.report.template_name, author: item.report.created_by_name, at: item.report.created_at }]
              : [],
        ),
        new Date().toISOString(),
      )
    : null
  const crewHasAccounts = Boolean(jobAccountStripEntries && jobAccountStripEntries.length > 0)
  const crewFoldKeys = phoneCrew ? crewFolds({ accounts: crewHasAccounts, parts: showMaterialsCostSection }) : []
  /** A fold under More on this job in the crew's window; drawn only for the folds this viewer gets. */
  const crewFold = (key: CrewFoldKey, node: ReactNode, count?: string): ReactNode =>
    crewFoldKeys.includes(key) ? (
      <PhoneFold key={key} title={CREW_FOLD_TITLES[key]} count={count} open={crewFoldsOpen.has(key)} onToggle={() => toggleCrewFold(key)}>
        {node}
      </PhoneFold>
    ) : null
  /** Last note's blue words: the Notes and reports fold opens for this look and comes into view. */
  const openCrewNotes = () => {
    setCrewFoldsOpen((prev) => new Set(prev).add('notes'))
    requestAnimationFrame(() => document.querySelector(`[data-phone-fold="${CREW_FOLD_TITLES.notes}"]`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }))
  }
  /** The notes and reports: the crew's own fold in the plain window, the Activity fold in the tabbed one, the panel itself on a desk. */
  const notesFold = (node: ReactNode, count?: string): ReactNode => (phoneCrew ? crewFold('notes', node, count) : fold('activity', node, count))

  // Backdrop-close fires only for a click on the backdrop itself (`target ===
  // currentTarget`). The satellite modals further down (Reports, Job Calendar,
  // Schedule, paid-email) render their own fixed overlays as siblings of the
  // panel *inside* this div, so a plain `onClick={onClose}` closed Job Detail —
  // and every stacked modal with it — on any click inside them. That is what
  // made Reports → "Add additional report" look like a dead button (v2.1167).
  return (
    <div
      style={
        paneMode
          ? undefined
          : {
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1004,
              // Safe-area aware (v2.1607): in the installed app the webview runs under
              // the iOS status bar / call pill, which clipped the title. env() is 0 in
              // plain browsers, so desktop keeps the plain 1rem.
              padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))',
              ...(narrowViewport ? { overscrollBehavior: 'contain' as const } : {}),
              // The crew's window on a phone fills the screen, as the tabbed window does (punch list #355, the crew half).
              ...(phoneCrew ? { padding: 'env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px)', alignItems: 'stretch' as const } : {}),
            }
      }
      onClick={(e) => !paneMode && e.target === e.currentTarget && onClose()}
      role="presentation"
    >
      <div
        role="dialog"
        aria-labelledby="detail-job-modal-title"
        style={{
          background: 'var(--surface)',
          borderRadius: phoneCrew ? 0 : 8,
          // Pane mode: the Job window's scroll container already pads 1.25rem —
          // padding here too doubled the whitespace under the tab bar (v2.1677).
          // The phone's crew bar: the body inside pads itself, so the bar can run edge to edge.
          padding: paneMode || phoneCrewBar ? 0 : '1.25rem',
          ...(accountManDisplay?.variant === 'only'
            ? { borderTop: '3px solid #dc2626', borderBottom: '3px solid #dc2626' }
            : {}),
          width: '100%',
          // Pane mode: the Job window's card provides size, scroll and shadow.
          ...(paneMode
            ? null
            : {
                maxWidth: 560,
                // min(…, 100%): a centered flex child taller than the overlay's padded
                // box overflows both ends and slides under the status bar (v2.1747).
                maxHeight: 'min(90vh, 100%)',
                overflow: phoneCrewBar ? 'hidden' : 'auto',
                boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
                // The phone's crew bar: the card fills the padded box, so the bar sits at the foot
                // of the screen even on a short job.
                ...(phoneCrewBar ? { display: 'flex', flexDirection: 'column' as const, height: '100%', maxHeight: '100%', maxWidth: 'none', boxShadow: 'none' } : {}),
              }),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* On a phone the plain window's body scrolls on its own under the crew bar (punch list #189, PR 4). */}
        {phoneCrew ? (
          <style>{`
            .crew-window-body [data-press-pad] { position: relative; }
            .crew-window-body [data-press-pad]::after { content: ''; position: absolute; top: calc(-1 * var(--press-pad-y, 0px)); bottom: calc(-1 * var(--press-pad-y, 0px)); left: calc(-1 * var(--press-pad-x, 0px)); right: calc(-1 * var(--press-pad-x, 0px)); }
          `}</style>
        ) : null}
        <div ref={crewBodyRef} className={phoneCrew ? 'crew-window-body' : undefined} style={phoneCrewBar ? { flex: 1, minHeight: 0, ...JOB_WINDOW_BODY_SCROLL, padding: '0.5rem 0.9rem 1.25rem' } : undefined}>
        {phoneCrew ? (
          <div data-testid="crew-window-head" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.25rem', paddingBottom: '0.25rem' }}>
            <div style={{ flex: 1, minWidth: 0, paddingTop: '0.45rem' }}>
              <h2 id="detail-job-modal-title" style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--text-strong)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.25rem 0.5rem', minWidth: 0 }}>
                <span style={{ wordBreak: 'break-word', minWidth: 0 }}>{modalTitleParts.name}</span>
                {crewStatus ? (
                  <span data-testid="crew-window-status" style={{ padding: '0.1rem 0.5rem', borderRadius: 999, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {crewStatus}
                  </span>
                ) : null}
              </h2>
              {crewQuiet.length ? (
                <div data-testid="crew-window-quiet-line" style={{ marginTop: '0.2rem', fontSize: '0.8125rem', color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                  {crewQuiet.join(' · ')}
                </div>
              ) : null}
            </div>
            <div data-navtrack="job-window" data-navbuttons="" onClickCapture={recordViewerNavClick} style={{ display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
              {crewRows.length ? (
                <button type="button" onClick={() => setCrewSheetOpen(true)} title="More on this job" aria-label="More on this job" aria-haspopup="dialog" style={{ ...crewPinStyle, fontSize: '1.5rem', letterSpacing: 1 }}>
                  ⋯
                </button>
              ) : null}
              <button type="button" onClick={onClose} title="Close" aria-label="Close job detail" style={crewPinStyle}>
                ✕
              </button>
            </div>
          </div>
        ) : null}
        <div
          style={{
            display: phoneCrew ? 'none' : 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            // Wrap so on narrow screens the action row drops BELOW the title
            // instead of squeezing a long job name to one word per line.
            flexWrap: 'wrap',
            gap: '0.35rem 1rem',
            width: '100%',
          }}
        >
          {paneTitleHidden || phoneCrew ? null : (
          <h2
            id="detail-job-modal-title"
            style={{
              margin: 0,
              fontSize: '1.125rem',
              wordBreak: 'break-word',
              flex: 1,
              minWidth: 'min(100%, 240px)',
              paddingRight: showDetailHeaderRightCluster ? '0.5rem' : 0,
            }}
          >
            {/* Pane mode: the trade pill below carries the number ("961 PLUM"),
                so the title chip would show it twice (v2.1677). */}
            {modalTitleParts.num && !paneMode ? (
              <span
                style={{
                  display: 'inline-block',
                  padding: '0.1rem 0.5rem',
                  marginRight: '0.45rem',
                  borderRadius: 6,
                  background: 'var(--bg-blue-tint)',
                  color: 'var(--text-blue-700)',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  verticalAlign: 'text-bottom',
                }}
              >
                {modalTitleParts.num}
              </span>
            ) : null}
            {modalTitleParts.name}
            {priorWords ? (
              <span style={{ marginLeft: '0.45rem', fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-muted)', whiteSpace: 'nowrap' }} title="Numbers this job answered to before a combine" data-testid="job-prior-numbers">
                {priorWords}
              </span>
            ) : null}
            {/* The job's kind (punch list #238): Project, Service call, or Kind not set until the office presses on the Edit tab. */}
            {fullJob ? <JobKindChip read={jobKindOfRow(fullJob)} style={{ marginLeft: '0.45rem' }} /> : null}
            {phonePane && fullJob?.status ? (
              <span
                style={{
                  display: 'inline-block',
                  marginLeft: '0.5rem',
                  padding: '0.1rem 0.5rem',
                  borderRadius: 999,
                  background: 'var(--bg-blue-tint)',
                  color: 'var(--text-blue-700)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  verticalAlign: 'middle',
                  whiteSpace: 'nowrap',
                }}
              >
                {fullJob.collections_at ? 'Collections' : (JOB_STEPPER_LABELS[fullJob.status as JobStepperStatus] ?? fullJob.status)}
              </span>
            ) : null}
          </h2>
          )}
          {/* One action row (v2.1529, Option B): pill · share · supply house · send-task · calendar · mail · gear · close.
              Narrow screens (v2.1607): full-width row under the title — the old
              55% cap forced a ragged two-line wrap once the cluster grew. */}
          <div
            data-navtrack="job-window"
            data-navbuttons=""
            onClickCapture={recordViewerNavClick}
            style={{
              // On a phone (punch list #355, v2.7271) the row's doors are the window's ⋯ sheet; the handlers stay here.
              display: phonePane ? 'none' : 'flex',
              alignItems: 'center',
              // Pane mode: full-width row, pill + icons pinned left (the
              // "Link to" cluster whose marginLeft:auto used to split the row
              // retired in v2.1695).
              justifyContent: paneMode ? 'flex-start' : 'flex-end',
              flexWrap: 'wrap',
              gap: narrowViewport ? '0.3rem' : '0.15rem',
              flexShrink: 0,
              maxWidth: narrowViewport || paneMode ? '100%' : '55%',
              ...(narrowViewport || paneMode ? { width: '100%' } : {}),
            }}
          >
            {showDetailHeaderRightCluster && headerTradePill ? (
              <span style={{ marginRight: '0.25rem', display: 'inline-flex' }}>
                {tradePillOpensStages ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleTradePillClick()
                    }}
                    title={`${headerTradePillTitleText ?? headerTradePill.label} — open this job in Jobs → Stages`}
                    aria-label={`${headerTradePillTitleText ?? headerTradePill.label}: open this job in Jobs → Stages`}
                    style={{ ...headerTradePill.style, marginTop: 0, cursor: 'pointer' }}
                  >
                    {/* Job window: the pill carries the job number ("961 PLUM") —
                        C#-numbered jobs have no title chip, so this is where the
                        number lives (v2.1677). */}
                    {paneMode && paneJobNumber && !paneTitleHidden ? `${paneJobNumber} ${headerTradePill.label}` : headerTradePill.label}
                  </button>
                ) : (
                  <span style={{ ...headerTradePill.style, marginTop: 0 }} title={headerTradePillTitleText}>
                    {paneMode && paneJobNumber && !paneTitleHidden ? `${paneJobNumber} ${headerTradePill.label}` : headerTradePill.label}
                  </span>
                )}
              </span>
            ) : null}
            {/* T5-02 (J6-9): the door into Job Summary from the job window. Not for assistants. */}
            {jobId && canOpenMoneyStory(viewerAuthRole) ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onClose()
                  navigate(moneyStoryHref(jobId))
                }}
                title="Open this job on Job Summary — revenue, costs, true profit"
                aria-label="Money story: open this job on Job Summary"
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '0.25rem 0.35rem',
                  color: 'var(--text-link)',
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                money story →
              </button>
            ) : null}
            {/* Pane mode (v2.1706): pill left, every icon pushed right — this
                zero-width spacer's auto margin does the split. */}
            {paneMode ? <span aria-hidden style={{ marginLeft: 'auto' }} /> : null}
            {canShareSupplyHouse && fullJob ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setSupplyHouseShareOpen(true)
                }}
                title={jobAccountShareIconTitle(jobAccountShares ?? [], (iso) => new Date(iso).toLocaleDateString())}
                aria-label="Add job account"
                data-word="Job account"
                data-job-account={jobAccountOnFile ? 'on-file' : undefined}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.35rem',
                  margin: 0,
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  // Teal = a job account packet is on record (v2.3160); literal, no teal tokens exist.
                  color: jobAccountOnFile ? '#0f766e' : 'var(--text-600)',
                  borderRadius: 4,
                }}
              >
                {/* Storefront glyph */}
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={18} height={18} fill="currentColor" aria-hidden>
                  <path d="M96 96L544 96L592 224L592 256C592 291.3 563.3 320 528 320C505.1 320 485 307.9 473.6 289.7C462.3 307.9 442.2 320 419.2 320C396.2 320 376.1 307.9 364.8 289.7C353.4 307.9 333.3 320 310.4 320C287.4 320 267.3 307.9 256 289.7C244.7 307.9 224.6 320 201.6 320C178.6 320 158.5 307.9 147.2 289.7C135.8 307.9 115.7 320 92.8 320C69.9 320 48 291.3 48 256L48 224L96 96zM112 352L112 544L288 544L288 432L384 432L384 544L528 544L528 352C534 352 550 350 560 344L560 544C560 561.7 545.7 576 528 576L112 576C94.3 576 80 561.7 80 544L80 344C90 350 106 352 112 352z" />
                </svg>
              </button>
            ) : null}
            {/* Paid-in-full email sits left of the calendar (owner call,
                v2.1709); the green "$" badge says PAID at a glance (v2.1706). */}
            {/* Punch list #188 row 49 (v2.6760): the assistants bill and collect, so the office sends it (paid-job-email admits the same set). */}
            {showDetailHeaderRightCluster && isOfficeRole(authRole) && jobId ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setPaidEmailModalOpen(true)
                }}
                title="Email the paid-in-full report"
                aria-label="Email the paid-in-full report"
                data-word="Paid report"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.35rem',
                  margin: 0,
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-600)',
                  borderRadius: 4,
                }}
              >
                {/* 18px, not 20: the filled envelope is optically denser than
                    the outline neighbors. */}
                <span style={{ position: 'relative', display: 'inline-flex' }}>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 512 512"
                    width={18}
                    height={18}
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M48 64C21.5 64 0 85.5 0 112c0 15.1 7.1 29.3 19.2 38.4L236.8 313.6c11.4 8.5 27 8.5 38.4 0L492.8 150.4c12.1-9.1 19.2-23.3 19.2-38.4c0-26.5-21.5-48-48-48L48 64zM0 176L0 384c0 35.3 28.7 64 64 64l384 0c35.3 0 64-28.7 64-64l0-208L294.4 339.2c-22.8 17.1-54 17.1-76.8 0L0 176z" />
                  </svg>
                  <span
                    aria-hidden
                    style={{
                      position: 'absolute',
                      top: -5,
                      right: -5,
                      fontSize: '0.65rem',
                      fontWeight: 800,
                      lineHeight: 1,
                      color: '#16a34a',
                      background: 'var(--surface)',
                      borderRadius: '50%',
                      padding: '1px 2px',
                    }}
                  >
                    $
                  </span>
                </span>
              </button>
            ) : null}
            {/* Calendar sits left of send-task (owner call, v2.1706). */}
            {showDetailHeaderRightCluster && showWeekDispatchButton ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setJobCalendarOpen(true)
                }}
                title="Open the job calendar — days scheduled, who, and every appointment"
                aria-label="Open the job calendar"
                data-word="Calendar"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.35rem',
                  margin: 0,
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-link)',
                  borderRadius: 4,
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 640 640"
                  width={20}
                  height={20}
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M224 64C206.3 64 192 78.3 192 96L192 128L160 128C124.7 128 96 156.7 96 192L96 240L544 240L544 192C544 156.7 515.3 128 480 128L448 128L448 96C448 78.3 433.7 64 416 64C398.3 64 384 78.3 384 96L384 128L256 128L256 96C256 78.3 241.7 64 224 64zM96 288L96 480C96 515.3 124.7 544 160 544L480 544C515.3 544 544 515.3 544 480L544 288L96 288z" />
                </svg>
              </button>
            ) : null}
            {showWorkflowLink && jobId ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  openSendJobAsTask()
                }}
                disabled={!sendJobAsTaskReady}
                title="Send this job to someone as a task"
                aria-label="Send job as a task"
                data-word="Send"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: sendJobAsTaskReady ? 1 : 0.5,
                  padding: '0.35rem',
                  margin: 0,
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  color: '#7c3aed',
                  borderRadius: 4,
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 640 640"
                  width={17}
                  height={17}
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M576 64L64 288L240 352L240 496L328 400L472 512L576 64z" />
                </svg>
              </button>
            ) : null}
            {writeUpChangeDoor && jobId ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setWriteUpChangeOpen(true)
                }}
                title="Make change order on this job"
                aria-label="Make change order"
                data-word="Change order"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.35rem',
                  margin: 0,
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-link)',
                  borderRadius: 4,
                }}
              >
                <WriteUpChangeGlyph size={20} />
              </button>
            ) : null}
            {showDetailHeaderRightCluster ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.15rem' }}>
              {showEditJobButton ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleEditJobClick()
                  }}
                  title="Edit job"
                  aria-label="Edit job"
                  data-word="Edit"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0.35rem',
                    margin: 0,
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-600)',
                    borderRadius: 4,
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 640 640"
                    width={20}
                    height={20}
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M259.1 73.5C262.1 58.7 275.2 48 290.4 48L350.2 48C365.4 48 378.5 58.7 381.5 73.5L396 143.5C410.1 149.5 423.3 157.2 435.3 166.3L503.1 143.8C517.5 139 533.3 145 540.9 158.2L570.8 210C578.4 223.2 575.7 239.8 564.3 249.9L511 297.3C511.9 304.7 512.3 312.3 512.3 320C512.3 327.7 511.8 335.3 511 342.7L564.4 390.2C575.8 400.3 578.4 417 570.9 430.1L541 481.9C533.4 495 517.6 501.1 503.2 496.3L435.4 473.8C423.3 482.9 410.1 490.5 396.1 496.6L381.7 566.5C378.6 581.4 365.5 592 350.4 592L290.6 592C275.4 592 262.3 581.3 259.3 566.5L244.9 496.6C230.8 490.6 217.7 482.9 205.6 473.8L137.5 496.3C123.1 501.1 107.3 495.1 99.7 481.9L69.8 430.1C62.2 416.9 64.9 400.3 76.3 390.2L129.7 342.7C128.8 335.3 128.4 327.7 128.4 320C128.4 312.3 128.9 304.7 129.7 297.3L76.3 249.8C64.9 239.7 62.3 223 69.8 209.9L99.7 158.1C107.3 144.9 123.1 138.9 137.5 143.7L205.3 166.2C217.4 157.1 230.6 149.5 244.6 143.4L259.1 73.5zM320.3 400C364.5 399.8 400.2 363.9 400 319.7C399.8 275.5 363.9 239.8 319.7 240C275.5 240.2 239.8 276.1 240 320.3C240.2 364.5 276.1 400.2 320.3 400z" />
                  </svg>
                </button>
              ) : null}
            </div>
            ) : null}
            {/* Share anchors the far right (owner call, v2.1706). */}
            <ShareJobButton jobId={jobId} fields={shareFields} size={18} padding="0.35rem" color="var(--text-600)" word="Share" />
            {!paneMode ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onClose()
                }}
                title="Close"
                aria-label="Close job detail"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.3rem 0.5rem',
                  margin: 0,
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  fontSize: '1.15rem',
                  lineHeight: 1,
                  borderRadius: 4,
                }}
              >
                ✕
              </button>
            ) : null}
          </div>
        </div>
        {accountManDisplay ? (
          <div style={{ marginTop: '0.4rem', fontSize: '0.8125rem' }}>{renderAccountManChip(accountManDisplay)}</div>
        ) : null}

        {(phonePane && !paneBodyHidden) || phoneCrew ? <PhoneSectionTitle first>Where</PhoneSectionTitle> : null}
        {/* Option B photo header (v2.1529): Street View leads as a slim banner with the
            address pinned on it; when there's no imagery (or still loading with nothing
            to show yet) the address falls back to a plain map-link row. */}
        {mapsAddressLine && (streetViewLoading || streetViewImgUrl) ? (
          <div
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation()
              openStreetView()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.stopPropagation()
                openStreetView()
              }
            }}
            title="Open Street View in Google Maps"
            aria-label="Open Street View in Google Maps"
            style={{
              position: 'relative',
              width: '100%',
              height: bandSlim ? 90 : 110,
              marginBottom: bandSlim ? '0.6rem' : 0,
              marginTop: '0.75rem',
              borderRadius: 6,
              border: '1px solid var(--border)',
              overflow: 'hidden',
              background: 'var(--bg-muted)',
              cursor: streetViewImgUrl ? 'pointer' : 'default',
              padding: 0,
              display: 'block',
              textAlign: 'left' as const,
            }}
          >
            {streetViewLoading ? (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8125rem',
                  color: 'var(--text-muted)',
                }}
              >
                Loading preview…
              </div>
            ) : null}
            {streetViewImgUrl ? (
              <img
                src={streetViewImgUrl}
                alt={`Street View near ${mapsAddressLine}`}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                  verticalAlign: 'top',
                }}
              />
            ) : null}
            <span
              role="link"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation()
                openMapsAddress()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  openMapsAddress()
                }
              }}
              title="Open address in Google Maps"
              aria-label="Open address in Google Maps"
              style={{
                position: 'absolute',
                left: 8,
                bottom: 8,
                maxWidth: '80%',
                // On-photo scrim: fixed dark glass in both themes so white text always reads.
                background: 'rgba(10, 14, 20, 0.62)',
                color: '#fff',
                borderRadius: 6,
                padding: '0.3rem 0.6rem',
                fontSize: '0.8125rem',
                textDecoration: 'underline',
                cursor: 'pointer',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              📍 {mapsAddressLine}
            </span>
          </div>
        ) : mapsAddressLine ? (
          <div style={{ marginTop: '0.75rem', minWidth: 0 }}>
            <span
              role="link"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation()
                openMapsAddress()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  openMapsAddress()
                }
              }}
              title="Open address in Google Maps"
              aria-label="Open address in Google Maps"
              style={{
                color: 'var(--text-link)',
                cursor: 'pointer',
                textDecoration: 'underline',
                fontSize: '0.9375rem',
                wordBreak: 'break-word',
                display: 'inline-block',
              }}
            >
              📍 {mapsAddressLine}
            </span>
          </div>
        ) : null}

        {/* Trips on this job (punch list #379, PR 6): one line under the address on a job a trip names, on the Job tab. Every other job draws nothing here. */}
        {jobTrips.line && jobId && detailJob ? (
          <div style={paneBodyHidden ? { display: 'none' } : { marginTop: '0.6rem' }}>
            <JobTripsLine trips={jobTrips} job={{ id: jobId, label: ledgerJobLabel, name: (detailJob.job_name ?? '').trim() }} developmentId={detailJob.development_id ?? null} siteName={('development_name' in detailJob ? detailJob.development_name : (detailJob.development?.name ?? null))?.trim() ?? ''} todayYmd={todayYmdInAppTz()} onLeave={onClose} />
          </div>
        ) : null}

        {/* Painted maps (punch list #345): the way in and what is where, as lines under the address. A painted map is the
            address, continued, so it sits in this band and shows on every tab. */}
        {open && jobId ? (
          <div style={bandSlim ? { display: 'none' } : { marginTop: '0.6rem' }}>
            <JobPaintedMapsStrip
              jobId={jobId}
              addCentred={phoneShape}
              // The crew's plain window draws each place as a row with its photo (punch list #413). The office's tabbed window
              // keeps its band short, since the band sits over every tab: it has the Map tab for the same places.
              rows={!paneMode}
              developmentId={detailJob?.development_id ?? null}
              jobLabel={(fullJob ?? limitedJob)?.job_name ?? null}
              developmentLabel={detailJob ? ('development_name' in detailJob ? detailJob.development_name : (detailJob.development?.name ?? null)) : null}
              address={mapsAddressLine || null}
            />
          </div>
        ) : null}

        {/* A job's Drive photos (punch list #164, PR 5): the strip under the address, read from the customer's folder and
            never copied out; a job with no folder link says so with the door to set it. */}
        {open && jobId ? (
          <div style={bandSlim ? { display: 'none' } : { marginTop: '0.75rem' }}>
            <JobPhotosStrip
              jobId={jobId}
              banner={phoneShape}
              onAddPhoto={phoneShape && (fullJob ?? limitedJob) ? () => setPhotosWindowOpen(true) : undefined}
              rev={photosRev}
              driveLink={(fullJob ?? limitedJob)?.google_drive_link}
              picturesLink={(fullJob ?? limitedJob)?.job_pictures_link}
              onSetFolder={
                canEditJobLinks
                  ? () => {
                      setAddLinkTarget({ field: 'google_drive_link', label: 'Customer Files' })
                      setAddLinkUrl('')
                    }
                  : undefined
              }
            />
          </div>
        ) : null}

        {/* A checklist per stage (punch list #164, PR 3): the job's stages with a checklist, under the address, each
            opening its sheet. Nothing is drawn until the office types the questions. The crew's window on a phone
            draws them in Today's work instead (v2.7376). */}
        {open && jobId && !(phoneCrew && !fullJob) ? (
          <div style={bandSlim ? { display: 'none' } : { marginTop: '0.75rem' }}>
            <JobStageChecklistStrip jobId={jobId} plansUrl={(fullJob ?? limitedJob)?.job_plans_link} openStage={openStageChecklist} />
          </div>
        ) : null}

        {/* Job-window header split (v2.1676): everything ABOVE this line —
            title, action icons, Street View / map band — stays visible on
            every tab; the read-view body below hides on Edit/Bill. */}
        <div style={paneBodyHidden ? { display: 'none' } : undefined}>
        {showTopBand ? (
          <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {phoneShape && detailJob ? (
              <>
                <PhoneSectionTitle>Who</PhoneSectionTitle>
                {forSub && !ourLead ? <p data-testid="crew-window-who-reading" style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>Reading who runs this job…</p> : (
                <JobWindowWho
                  // A sub's window names our lead and their number; the customer is on the title's quiet line.
                  name={forSub ? (ourLead?.name ?? '') : (detailJob.customer_name?.trim() ?? '')}
                  nameNote={forSub ? ourLead?.note : undefined}
                  phone={forSub ? (ourLead?.phone ?? '') : (detailJob.customer_phone?.trim() ?? '')}
                  email={forSub ? '' : (detailJob.customer_email?.trim() ?? '')}
                  // The crew's window: no email row for a helper or a sub, and the portal press is the office's.
                  emailRow={!(phoneCrew && isSubcontractorLikeRole(authRole as UserRole))}
                  customerId={phoneCrew ? null : 'customer_id' in detailJob ? (detailJob.customer_id ?? null) : null}
                  gcName={(() => {
                    if (forSub) return ''
                    const gc = ('gc_customer_name' in detailJob ? detailJob.gc_customer_name : (detailJob.gcCustomer?.name ?? null))?.trim() ?? ''
                    return gc.toLowerCase() === (detailJob.customer_name?.trim() ?? '').toLowerCase() ? '' : gc
                  })()}
                  developmentName={('development_name' in detailJob ? detailJob.development_name : (detailJob.development?.name ?? null))?.trim() ?? ''}
                  onOpenDevelopment={
                    detailJob.development_id
                      ? () => {
                          const id = detailJob.development_id
                          if (!id) return
                          onClose()
                          openDevelopmentFromWindow({ id, name: (('development_name' in detailJob ? detailJob.development_name : (detailJob.development?.name ?? null))?.trim() ?? '') || '—' }, pathname, navigate)
                        }
                      : undefined
                  }
                  onText={
                    fullJob
                      ? () => {
                          setCustomerDoorKind('text')
                          setCustomerDoorOpen(true)
                        }
                      : undefined
                  }
                  onEmail={
                    fullJob
                      ? () => {
                          setCustomerDoorKind('email')
                          setCustomerDoorOpen(true)
                        }
                      : undefined
                  }
                  links={[
                    { key: 'files', label: 'Files', url: (fullJob ?? limitedJob)?.google_drive_link?.trim() ?? '', onAdd: canEditJobLinks ? () => { setAddLinkTarget({ field: 'google_drive_link', label: 'Customer Files' }); setAddLinkUrl('') } : undefined },
                    { key: 'photos', label: 'Photos', url: (fullJob ?? limitedJob)?.job_pictures_link?.trim() ?? '', onAdd: canEditJobLinks ? () => { setAddLinkTarget({ field: 'job_pictures_link', label: 'Customer Photos' }); setAddLinkUrl('') } : undefined },
                  ]}
                />
                )}
              </>
            ) : null}
            <div style={phoneShape ? { display: 'none' } : { display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
              {detailJob ? (
                <div style={{ flex: 1, minWidth: 0 }}>
                  <DetailJobModalCustomerPanel
                    customerName={detailJob.customer_name}
                    customerId={'customer_id' in detailJob ? (detailJob.customer_id ?? null) : null}
                    customerPhone={detailJob.customer_phone}
                    customerEmail={detailJob.customer_email}
                    ourLead={ourLead}
                    gcCustomerName={'gc_customer_name' in detailJob ? detailJob.gc_customer_name : detailJob.gcCustomer?.name ?? null}
                    developmentName={'development_name' in detailJob ? detailJob.development_name : detailJob.development?.name ?? null}
                    developmentId={detailJob.development_id ?? null}
                    onLeave={onClose}
                    onOpenCustomerDoor={
                      fullJob
                        ? (kind) => {
                            setCustomerDoorKind(kind)
                            setCustomerDoorOpen(true)
                          }
                        : undefined
                    }
                  />
                </div>
              ) : (
                <div style={{ flex: 1, minWidth: 0 }} />
              )}
              <div style={{ flexShrink: 0 }}>
                <JobDetailLinkIcons
                  googleDriveLink={(fullJob ?? limitedJob)?.google_drive_link}
                  jobPicturesLink={(fullJob ?? limitedJob)?.job_pictures_link}
                  canEdit={canEditJobLinks}
                  onAddLink={(t) => {
                    setAddLinkTarget(t)
                    setAddLinkUrl('')
                  }}
                />
              </div>
            </div>
            {!phoneShape && jobId ? (
              <JobAccountsStrip
                jobId={jobId}
                jobLabel={modalTitle}
                jobAddress={mapsAddressLine || null}
                entries={jobAccountStripEntries}
                onChanged={jobAccountStrips.reload}
                onSheetOpenChange={setJobAccountSheetOpen}
              />
            ) : null}
            {scheduleContext && !phoneShape ? (
              <div
                style={{
                  minWidth: 0,
                  padding: '0.65rem 0.75rem',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  fontSize: '0.875rem',
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 4 }}>
                  Scheduled block - {scheduleFormatWeekdayOnly(scheduleContext.workDate)}
                </div>
                <div style={{ color: 'var(--text-700)' }}>
                  {scheduleFormatDateLongNoWeekday(scheduleContext.workDate)} ·{' '}
                  {scheduleFormatWindow(scheduleContext.timeStart, scheduleContext.timeEnd)}
                </div>
                {scheduleContext.note?.trim() ? (
                  <div style={{ color: 'var(--text-muted)', marginTop: 6, wordBreak: 'break-word' }}>
                    {scheduleContext.note.trim()}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {phonePane && fullJob ? (() => {
          const next = nextOnSite(detailScheduleBlocks, todayYmdInAppTz()) ?? (scheduleContext ? nextOnSite([{ work_date: scheduleContext.workDate, time_start: scheduleContext.timeStart, time_end: scheduleContext.timeEnd }], '0000-00-00') : null)
          const newest = threadNotes.activity.reduce<string | null>((best, item) => {
            const at = item.kind === 'note' ? item.note.created_at : item.kind === 'report' ? item.report.created_at : null
            return at && (!best || at > best) ? at : best
          }, null)
          const waiting = waitingOnWords({ status: fullJob.status, verb: phoneVerb, lastActivityIso: newest, nowIso: new Date().toISOString() })
          const calendar = canCalendar ? () => setJobCalendarOpen(true) : undefined
          return (
            <>
              <PhoneSectionTitle>What's happening</PhoneSectionTitle>
              {heldChangeRows}
              <PhoneRow
                testId="job-window-next-on-site"
                label="Next on site"
                value={next ? (
                  <>
                    {next.day}
                    <span style={{ display: 'block' }}>{next.hours}</span>
                  </>
                ) : NOTHING_SCHEDULED}
                sub={next?.who || undefined}
                act={calendar ? OPEN_THE_CALENDAR : null}
                onAct={calendar}
              />
              <PhoneRow
                testId="job-window-waiting-on"
                label="Waiting on"
                value={
                  <>
                    {waiting.lead}{' '}
                    {waiting.ours && onPhoneVerb ? (
                      <button type="button" onClick={onPhoneVerb} style={{ padding: 0, border: 'none', background: 'none', font: 'inherit', color: 'var(--text-link)', cursor: 'pointer' }}>
                        {waiting.verb}
                      </button>
                    ) : (
                      waiting.verb
                    )}
                  </>
                }
                sub={waiting.quiet || undefined}
                act={!waiting.ours && waiting.act && onPhoneVerb ? waiting.act : null}
                onAct={onPhoneVerb ?? undefined}
              />
            </>
          )
        })() : null}
        {/* Today's work (punch list #355, v2.7376): the open stage, the checklists, the plans and what is on site,
            fourth on the crew's phone. The limited row only: it is the crew's read, and the full body has its own Plans. */}
        {phoneCrew && jobId && limitedJob && !fullJob && !loading && !error ? (
          <CrewTodaysWork
            jobId={jobId}
            stageRev={crewStageRev}
            plans={<DetailJobModalPlans job={{ id: limitedJob.id, job_name: limitedJob.job_name, hcp_number: limitedJob.hcp_number, job_plans_link: limitedJob.job_plans_link }} onWords={setCrewPlansWords} />}
            plansWords={crewPlansWords}
            plansUrl={limitedJob.job_plans_link}
            openStage={openStageChecklist}
            foldsOpen={crewFoldsOpen}
            onToggleFold={toggleCrewFold}
            onLeave={onClose}
          />
        ) : null}
        {phoneCrew && (scheduleContext || crewLastNote || subPay || heldChangeRows) ? (
          <>
            <PhoneSectionTitle>What's happening</PhoneSectionTitle>
            {heldChangeRows}
            {scheduleContext ? (() => {
              const block = nextOnSite([{ work_date: scheduleContext.workDate, time_start: scheduleContext.timeStart, time_end: scheduleContext.timeEnd }], '0000-00-00')
              return block ? (
                <PhoneRow
                  testId="crew-window-block"
                  label={crewBlockLabel(scheduleContext.workDate, todayYmdInAppTz())}
                  value={
                    <>
                      {block.day}
                      <span style={{ display: 'block' }}>{block.hours}</span>
                    </>
                  }
                  sub={scheduleContext.note?.trim() || undefined}
                />
              ) : null
            })() : null}
            {subPay ? (
              <PhoneRow
                testId="crew-window-your-pay"
                label="Your pay"
                value={subPay.words.value}
                sub={subPay.words.lines.map((line) => (
                  <span key={line} style={{ display: 'block' }}>
                    {line}
                  </span>
                ))}
                act={subPay.portalUrl ? OPEN_YOUR_PORTAL : null}
                onAct={subPay.portalUrl ? () => openInExternalBrowser(subPay.portalUrl as string) : undefined}
              />
            ) : null}
            {crewLastNote ? <PhoneRow testId="crew-window-last-note" label="Last note" value={crewLastNote.value} sub={crewLastNote.sub} act="Read the notes" onAct={openCrewNotes} /> : null}
          </>
        ) : null}
        {/* v2.6585 (punch list #255): the job's target in hours, for any job: the expected hours, else the labor budget, else none yet.
            The crew's window on a phone leaves it out: none of its roles sets the hours (punch list #355, the crew half). */}
        {/* At a desk the window has no What's happening section, so a change not yet seen is held here, above the thread. */}
        {heldChangeRows && !phonePane && !phoneCrew ? (
          <div data-testid="job-window-changes-held" style={{ margin: '0.5rem 0 0.75rem' }}>
            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-muted)' }}>{CHANGES_ON_THIS_JOB}</div>
            {heldChangeRows}
          </div>
        ) : null}
        {jobId && !phoneCrew ? <JobTargetLine jobId={jobId} row={phonePane} /> : null}
        {/* v2.5946 (punch list #185): the job's review ask, the stars and the words, and I called on a low one. */}
        {jobId ? <JobReviewLine jobId={jobId} /> : null}

        {!phonePane ? theirJourney : null}

        <div
          style={{ marginTop: '0.75rem' }}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          role="presentation"
        >
          {customerDoorOpen && fullJob ? (
            <JobCustomerSheet
              job={fullJob}
              initialKind={customerDoorKind}
              onClose={() => setCustomerDoorOpen(false)}
              onSent={threadNotes.reload}
              openThread={async (customerId) => {
                const contactId = await contactForCustomer(customerId)
                setCustomerDoorOpen(false)
                onClose()
                navigate(messagesThreadHref(contactId))
              }}
            />
          ) : null}
          {summaryOffered && fullJob && phonePane ? (
            <>
              <PhoneSectionTitle>The thread</PhoneSectionTitle>
              <JobWindowThread
                summary={summary}
                loading={summaryRead.loading}
                customerLines={customerLines}
                nowIso={summaryRead.facts?.readAtIso ?? new Date().toISOString()}
                onOpenHref={(href) => {
                  onClose()
                  navigate(href)
                }}
                onOpenThread={() => {
                  const customerId = fullJob.customer_id
                  if (!customerId) return
                  void contactForCustomer(customerId).then((contactId) => {
                    onClose()
                    navigate(messagesThreadHref(contactId))
                  })
                }}
              />
            </>
          ) : summaryOffered && fullJob ? (
            <JobThreadSummary
              customerName={summaryCustomerName}
              narrow={narrowViewport}
              summary={summary}
              loading={summaryRead.loading}
              failed={summaryRead.failed}
              onReadAgain={summaryRead.reread}
              onKeep={threadNotes.canPost ? () => void keepSummary() : undefined}
              keeping={summaryKeeping}
              kept={summary !== null && summaryKeptFor === summary.stamp}
              onOpenLine={(href) => {
                onClose()
                navigate(href)
              }}
            />
          ) : null}
          {/* My email's door on the job (punch list #263 PR A, v2.6730): under Where it stands, the viewer's own mail with the
              job's people that is not on this job yet, read once as the window opened and kept nowhere, with Yes on each. */}
          {summaryOffered && fullJob && jobId && summaryRead.facts ? (
            <MyMailJobLine
              job={{ kind: 'pipeline', id: jobId, key: `pipeline:${jobId}`, num: ledgerJobLabel, name: (fullJob.job_name ?? '').trim() }}
              who={summaryCustomerName}
              contactIds={summaryRead.facts.people}
              narrow={narrowViewport}
              onTagged={summaryRead.reread}
              onOpenThread={(contactId) => {
                onClose()
                navigate(messagesThreadHref(contactId))
              }}
              onOpenHref={(href) => {
                onClose()
                navigate(href)
              }}
            />
          ) : null}
          {phoneShape ? <PhoneSectionTitle>More on this job</PhoneSectionTitle> : null}
          {/* Questions on this job (punch list #208 PR 4b): the job's own log under Where it stands, with Ask the estimators and Ask Dispatch. */}
          {fullJob && jobId
            ? fold(
                'questions',
                <div style={{ marginBottom: phonePane ? 0 : '0.75rem' }}>
                  <RecordQuestions record={{ kind: 'job', job: fullJob }} role={authRole as UserRole | null} />
                </div>,
              )
            : null}
          {open && jobId && fullJob && isOfficeRole(authRole) && <JobHandoff job={jobId} label={fullJob.job_name + ' · ' + fullJob.job_address} onChange={threadNotes.reload} />}
          {notesFold(
          <JobThreadNotesPanel
            activity={threadActivity}
            clockTripTags={jobTrips.clockTags}
            loading={threadNotes.loading}
            canPost={threadNotes.canPost}
            draft={threadNotes.draft}
            onDraftChange={threadNotes.setDraft}
            onSubmit={() => void threadNotes.submitNote()}
            tagJobId={fullJob?.id ?? null}
            tagViewerId={authUser?.id ?? null}
            onSubmitTagged={(tagged) => void threadNotes.submitNote(tagged)}
            submitting={threadNotes.submitting}
            noteDeleteJob={fullJob ? { job_name: fullJob.job_name, customer_name: fullJob.customer_name } : null}
            onNoteDeleted={threadNotes.reload}
            jobThreadStampActions={stampsOffered && !narrowViewport ? { onArrived: stampArrived, onLeaving: stampLeaving } : undefined}
            pctComplete={fullJob?.pct_complete ?? null}
            onLeaveReport={fullJob && canLeaveJobFieldReport(authRole) ? () => setLeaveReportOpen(true) : undefined}
            canEditPct={canEditJobPctComplete && fullJob != null}
            pctSaving={pctSaving}
            onCommitPct={(value, note) => void commitPctWithNote(value, note)}
            showSectionTitle={false}
            showEmptyPlaceholder={false}
            customerLines={customerLines}
            showComposerLabel={false}
            viewerRole={authRole as UserRole | null}
            hostCard={phoneShape}
            customerBox={
              fullJob && jobBoxOffered(authRole as UserRole | null)
                ? {
                    // Residential R2: Text and Email to the job's customer, tied to this job, beside the crew's note.
                    render: (kind) => (
                      <JobCustomerBox
                        kind={kind}
                        jobId={fullJob.id}
                        jobName={jobBoxJobName(fullJob)}
                        customerId={fullJob.customer_id ?? null}
                        jobStatus={fullJob.status ?? null}
                        onSent={threadNotes.reload}
                      />
                    ),
                  }
                : undefined
            }
          />,
            foldCountWords(threadNotes.activity.length || null),
          )}
        </div>

        {loading ? <p style={{ margin: '1rem 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Loading…</p> : null}
        {error ? (
          <p style={{ margin: '1rem 0 0', fontSize: '0.875rem', color: 'var(--text-red-700)', whiteSpace: 'pre-wrap' }}>{error}</p>
        ) : null}
        {/* A job that waits on a paper is shut to this read, and the lock's own read can lag (finding 12): one press reads both again. */}
        {!loading && jobNotFoundOffersCheck(error, authRole) ? (
          <div style={{ margin: '0.5rem 0 0', display: 'grid', gap: '0.5rem', justifyItems: 'start' }} data-testid="job-not-found-check">
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>{JOB_NOT_FOUND_WORDS.hint}</p>
            <button
              type="button"
              disabled={checkingLock}
              onClick={() => {
                setCheckingLock(true)
                void rereadJobsClosedToMe()
                  .then(() => loadDetail())
                  .finally(() => setCheckingLock(false))
              }}
              style={{ minHeight: 44, padding: '0.5rem 0.9rem', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, borderRadius: 7, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', cursor: checkingLock ? 'wait' : 'pointer' }}
            >
              {checkingLock ? JOB_NOT_FOUND_WORDS.checking : JOB_NOT_FOUND_WORDS.again}
            </button>
          </div>
        ) : null}

        {!loading && !error && fullJob ? (
          (() => {
            const head = (
              <>
            {showWorkflowLink && fullJob.project_id ? (
              <div style={{ marginBottom: '0.75rem' }}>
                <Link
                  to={`/workflows/${fullJob.project_id}`}
                  style={{
                    fontSize: '0.875rem',
                    padding: '0.25rem 0.5rem',
                    background: 'var(--bg-blue-tint)',
                    color: 'var(--text-blue-700)',
                    borderRadius: 4,
                    textDecoration: 'none',
                    fontWeight: 500,
                    display: 'inline-block',
                  }}
                >
                  Project: {fullJob.project?.name ?? 'Open workflow'}
                </Link>
              </div>
            ) : null}
            <div style={jobDetailDateBandStyle}>
              <DetailRow label="Last work date" noBottomMargin centered softBox>
                <span title={formatJobDetailModalDateTitleFromYmd(fullJob.last_work_date) ?? undefined}>
                  {formatJobDetailModalDateFromYmd(fullJob.last_work_date) ?? '—'}
                </span>
              </DetailRow>
              <DetailRow label="Last bill date" noBottomMargin centered softBox>
                <span
                  title={
                    jobDetailBillingHoverTitle(
                      fullJobRecordedBilling?.ymd,
                      fullJobRecordedBilling?.tooltip,
                    ) ?? undefined
                  }
                >
                  {formatJobDetailModalDateFromYmd(fullJobRecordedBilling?.ymd) ?? '—'}
                </span>
              </DetailRow>
            </div>
            <div style={jobDetailStatusRowStyle}>
              <DetailRow label="Status" noBottomMargin centered>
                <JobLedgerStatusPipeline status={fullJob.status} />
              </DetailRow>
            </div>


              </>
            )
            const plans = (
            <DetailJobModalPlans job={{ id: fullJob.id, job_name: fullJob.job_name, hcp_number: fullJob.hcp_number, job_plans_link: fullJob.job_plans_link }} />
            )
            const tail = (
              <>
            <div style={{ marginTop: '1rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9375rem', marginBottom: '0.5rem' }}>Assigned Team</div>
              {(() => {
                // The team by name (archived names through the fallback), and the estimate's author with the E chip (v2.6694).
                const people = jobPeopleRows(
                  (fullJob.team_members ?? []).map((tm) => ({ user_id: tm.user_id, name: tm.users?.name?.trim() || teamMemberNameFallback.get(tm.user_id) || '…' })),
                  estimateAuthor,
                )
                return people.length === 0 ? (
                  <EmptyState
                    compact
                    main="No team members yet."
                    next={showEditJobButton ? { label: 'Edit job', onPress: handleEditJobClick } : undefined}
                    tail={showEditJobButton ? 'adds them.' : undefined}
                  />
                ) : (
                  <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.875rem' }}>
                    {people.map((p) => (
                      <li key={p.userId} style={{ marginBottom: 4 }}>
                        {p.name}
                        {p.estimate ? <EstimateAuthorChip estimate={p.estimate} /> : null}
                      </li>
                    ))}
                  </ul>
                )
              })()}
            </div>

            <div style={{ marginTop: '1rem', ...jobDetailDateBandStyle }}>
              <DetailRow label="Job Start" noBottomMargin centered softBox>
                <StackedClockSessionTimestamp parts={jobStartParts} />
              </DetailRow>
              <DetailRow label="Last Work" noBottomMargin centered softBox>
                <StackedClockSessionTimestamp parts={lastWorkParts} />
              </DetailRow>
              <button
                type="button"
                onClick={() => setReportsModalOpen(true)}
                aria-label="Open reports for this job"
                style={{
                  ...detailRowSoftBoxStyle,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  cursor: 'pointer',
                  font: 'inherit',
                  color: 'inherit',
                }}
              >
                <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-muted)', marginBottom: 2 }}>
                  Reports
                </span>
                {/* Count-aware (the old box read "View all reports" whether the
                    job had 0 or 10 — reports looked like they weren't showing
                    up at all); the subline is the newest report's meta. */}
                {(fullJob.report_count ?? 0) > 0 ? (
                  <span style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-link)', textDecoration: 'underline' }}>
                    {fullJob.report_count} report{fullJob.report_count === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span style={{ fontSize: '0.9375rem', color: 'var(--text-faint)' }}>No reports yet</span>
                )}
                {fullJob.latestReport?.created_at ? (
                  /* Who + when only — the template name was noise here (owner
                     call, v2.1709); the report link says what it is. */
                  <span style={{ fontSize: '0.71875rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {[
                      fullJob.latestReport.author_name?.trim(),
                      formatDispatchNoteDaysAgoShortPhrase(fullJob.latestReport.created_at),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                ) : null}
              </button>
            </div>

            <div style={{ marginTop: '1rem' }}>
              <button
                type="button"
                onClick={() => setScheduleTimeSectionOpen((v) => !v)}
                aria-expanded={scheduleTimeSectionOpen}
                aria-controls="job-detail-schedule-sessions-panel"
                id="job-detail-schedule-sessions-toggle"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  width: '100%',
                  margin: 0,
                  padding: '0.15rem 0',
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  font: 'inherit',
                  fontWeight: 600,
                  fontSize: '0.9375rem',
                  color: 'var(--text-strong)',
                  textAlign: 'center',
                }}
              >
                <span aria-hidden style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {scheduleTimeSectionOpen ? '▼' : '▶'}
                </span>
                Schedule and recorded time
              </button>
              {scheduleTimeSectionOpen ? (
                <div id="job-detail-schedule-sessions-panel" role="region" aria-labelledby="job-detail-schedule-sessions-toggle">
                  <input
                    type="search"
                    value={jobDetailScheduleSessionsFilter}
                    onChange={(e) => setJobDetailScheduleSessionsFilter(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="Filter schedule and sessions"
                    aria-label="Filter schedule blocks and clock sessions"
                    title="Narrow calendar blocks and clock sessions in the lists below."
                    style={{
                      display: 'block',
                      width: '100%',
                      marginBottom: '0.5rem',
                      padding: '0.4rem 0.5rem',
                      fontSize: '0.875rem',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 4,
                      boxSizing: 'border-box',
                    }}
                  />
                  <JobDetailScheduleSessionsSection
                    hideTitle
                    loading={scheduleSessionsLoading}
                    error={scheduleSessionsError}
                    scheduleBlocks={detailScheduleBlocks}
                    clockSessions={detailClockSessions}
                    scheduleTruncated={detailScheduleTruncated}
                    sessionsTruncated={detailSessionsTruncated}
                    filterQuery={jobDetailScheduleSessionsFilter}
                    onClearFilter={() => setJobDetailScheduleSessionsFilter('')}
                    onSchedule={
                      showWeekDispatchButton && fullJob
                        ? () => {
                            setDetailScheduleInitialDate(null)
                            setDetailScheduleModalOpen(true)
                          }
                        : undefined
                    }
                  />
                </div>
              ) : null}
            </div>

              </>
            )
            const money = (
              <>
            {costsCardModel ? (
              <JobDetailCostsSummaryCard model={costsCardModel} onOpenCosts={onRequestTab ? () => onRequestTab('costs') : null} />
            ) : showMaterialsCostSection ? (
              <>
                <JobDetailMaterialsCostSection
                  loading={materialsSnapshotLoading}
                  snapshot={materialsSnapshot}
                  canExpand={canExpandJobDetailMaterials(authRole)}
                  billedMaterials={fullJob.materials ?? []}
                  teamLabor={showTeamLaborRow ? teamLaborRowState : undefined}
                />
                <JobChargesTimelineStandalone job={fullJob} includeTeamLabor={showJobCostBreakdownTeamLabor(authRole)} />
              </>
            ) : null}

            {showProfitSection && !costsCardModel ? (
              <JobDetailProfitSection
                loading={profitLaborLoading || materialsSnapshotLoading}
                failed={
                  profitLaborFailed ||
                  materialsSnapshot?.tallyFetchFailed === true ||
                  materialsSnapshot?.supplyInvoiceRpcFailed === true ||
                  materialsSnapshot?.mercuryFetchFailed === true
                }
                summary={profitSummary}
              />
            ) : null}
            {/* §3 partner split (PARTNERSHIPS_PLAN PR 5) — self-gating: renders
                only for devs on partner-flagged jobs; fail-soft pre-push. */}
            {authRole === 'dev' && jobId ? <PartnerJobSplitPanel jobId={jobId} /> : null}

            <div style={{ marginTop: '1rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9375rem', marginBottom: '0.5rem' }}>Specific Work (Fixtures / Tie-ins / Repair)</div>
              {(fullJob.fixtures ?? []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-faint)' }}>None</p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {fullJob.fixtures.map((f, index) => (
                    <li
                      key={f.id}
                      style={{
                        marginBottom: 6,
                        fontSize: '0.875rem',
                        display: 'flex',
                        gap: '0.35rem',
                        alignItems: 'flex-start',
                      }}
                    >
                      <span
                        style={{
                          color: 'var(--text-muted)',
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                          flexShrink: 0,
                        }}
                      >
                        [{index + 1}]
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span>
                          {f.line_unit_price != null && Number.isFinite(Number(f.line_unit_price)) && Number(f.line_unit_price) < 0 ? (
                            /* A discount row (v2.3252+): its signed amount, never "× count @". */
                            <>
                              {f.name || 'Discount'}
                              <span style={{ color: 'var(--text-green-800)', fontWeight: 600 }}>
                                {' '}
                                −<MoneyText text={formatCurrency(-Number(f.line_unit_price))} />
                              </span>
                            </>
                          ) : (
                            <>
                              {f.name || '—'} × {f.count}
                              {f.line_unit_price != null &&
                              Number.isFinite(Number(f.line_unit_price)) &&
                              Number(f.line_unit_price) > 0 ? (
                                <span style={{ color: 'var(--text-muted)' }}>
                                  {' '}
                                  @ <MoneyText text={formatCurrency(Number(f.line_unit_price))} /> ea.
                                </span>
                              ) : null}
                            </>
                          )}
                        </span>
                        {(f.line_description ?? '').trim() ? (
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', marginTop: 2, whiteSpace: 'pre-wrap' }}>
                            {(f.line_description ?? '').trim()}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {showJobDetailJobTotal(authRole) ? (
              <div style={{ marginTop: '1rem' }}>
                <DetailRow label="Job Total" noBottomMargin centered>
                  {fullJob.revenue != null ? <MoneyText text={formatCurrency(Number(fullJob.revenue))} /> : '—'}
                </DetailRow>
              </div>
            ) : null}

            <div style={{ marginTop: '1rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9375rem', marginBottom: '0.5rem' }}>Payments</div>
              {(fullJob.payments ?? []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-faint)' }}>None</p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {fullJob.payments.map((p) => (
                    <li
                      key={p.id}
                      style={{
                        padding: '0.45rem 0.5rem',
                        border: '1px solid var(--border)',
                        borderRadius: 4,
                        marginBottom: 6,
                        fontSize: '0.875rem',
                      }}
                    >
                      <MoneyText text={formatCurrency(Number(p.amount ?? 0))} />
                      {p.payment_type?.trim() ? (
                        <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>Type: {p.payment_type.trim()}</span>
                      ) : null}
                      {p.reference_number?.trim() ? (
                        <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>Ref: {p.reference_number.trim()}</span>
                      ) : null}
                      {p.note?.trim() ? <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>{p.note.trim()}</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ marginTop: '1rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9375rem', marginBottom: '0.5rem' }}>Invoices</div>
              {(fullJob.invoices ?? []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-faint)' }}>None</p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {fullJob.invoices.map((inv) => (
                    <li
                      key={inv.id}
                      style={{
                        padding: '0.45rem 0.5rem',
                        border: '1px solid var(--border)',
                        borderRadius: 4,
                        marginBottom: 6,
                        fontSize: '0.875rem',
                      }}
                    >
                      <MoneyText text={formatCurrency(Number(inv.amount ?? 0))} />
                      <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>{inv.status ?? ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
              </>
            )
            if (phonePane)
              return (
                <>
                  {fold('money', <>{phoneMoneyLine}{phoneAccountsLine}{money}</>)}
                  {fold('plans', plans)}
                  {fold('work', <>{head}{tail}</>)}
                  {fold('journey', theirJourney)}
                </>
              )
            return (
              <div style={{ marginTop: '1rem' }}>
                {head}
                {plans}
                {tail}
                {money}
              </div>
            )
          })()
        ) : null}

        {!loading && !error && limitedJob && phoneCrew ? (
          <div data-testid="crew-window-folds">
            {jobId
              ? crewFold(
                  'accounts',
                  <JobAccountsStrip jobId={jobId} jobLabel={modalTitle} jobAddress={mapsAddressLine || null} entries={jobAccountStripEntries} onChanged={jobAccountStrips.reload} onSheetOpenChange={setJobAccountSheetOpen} />,
                )
              : null}
            {crewFold(
              'parts',
              <>
                <JobDetailMaterialsCostSection loading={materialsSnapshotLoading} snapshot={materialsSnapshot} canExpand={canExpandJobDetailMaterials(authRole)} billedMaterials={[]} />
                {showJobDetailJobTotal(authRole) ? (
                  <div style={{ marginTop: '1rem' }}>
                    <DetailRow label="Job Total" noBottomMargin centered>
                      {limitedJob.revenue != null ? <MoneyText text={formatCurrency(Number(limitedJob.revenue))} /> : '—'}
                    </DetailRow>
                  </div>
                ) : null}
              </>,
            )}
            {showWorkflowLink && limitedJob.project_id ? (
              <Link to={`/workflows/${limitedJob.project_id}`} style={{ display: 'flex', alignItems: 'center', minHeight: 44, padding: '0.5rem 0.75rem', border: '1px solid var(--border)', borderRadius: 10, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-link)', textDecoration: 'none' }}>
                Open project workflow ›
              </Link>
            ) : null}
          </div>
        ) : !loading && !error && limitedJob ? (
          <div style={{ marginTop: '1rem' }}>
            {showWorkflowLink && limitedJob.project_id ? (
              <div style={{ marginBottom: '0.75rem' }}>
                <Link
                  to={`/workflows/${limitedJob.project_id}`}
                  style={{
                    fontSize: '0.875rem',
                    padding: '0.25rem 0.5rem',
                    background: 'var(--bg-blue-tint)',
                    color: 'var(--text-blue-700)',
                    borderRadius: 4,
                    textDecoration: 'none',
                    fontWeight: 500,
                    display: 'inline-block',
                  }}
                >
                  Open project workflow
                </Link>
              </div>
            ) : null}
            <div style={jobDetailDateBandStyle}>
              <DetailRow label="Last work date" noBottomMargin centered softBox>
                <span title={formatJobDetailModalDateTitleFromYmd(limitedJob.last_work_date) ?? undefined}>
                  {formatJobDetailModalDateFromYmd(limitedJob.last_work_date) ?? '—'}
                </span>
              </DetailRow>
              {/* No invoices/payments on limited fetch — cannot derive recorded billing */}
              <DetailRow label="Last bill date" noBottomMargin centered softBox>
                —
              </DetailRow>
            </div>
            <div style={jobDetailStatusRowStyle}>
              <DetailRow label="Status" noBottomMargin centered>
                <JobLedgerStatusPipeline status={limitedJob.status} />
              </DetailRow>
            </div>

            <DetailJobModalPlans job={{ id: limitedJob.id, job_name: limitedJob.job_name, hcp_number: limitedJob.hcp_number, job_plans_link: limitedJob.job_plans_link }} />

            {showMaterialsCostSection ? (
              <JobDetailMaterialsCostSection
                loading={materialsSnapshotLoading}
                snapshot={materialsSnapshot}
                canExpand={canExpandJobDetailMaterials(authRole)}
                billedMaterials={[]}
              />
            ) : null}

            {showJobDetailJobTotal(authRole) ? (
              <div style={{ marginTop: '1rem' }}>
                <DetailRow label="Job Total" noBottomMargin centered>
                  {limitedJob.revenue != null ? <MoneyText text={formatCurrency(Number(limitedJob.revenue))} /> : '—'}
                </DetailRow>
              </div>
            ) : null}

            <div
              style={{
                marginTop: '1rem',
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
              }}
            >
              <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-faint)', maxWidth: '100%' }}>
                Payments and invoices are not shown in this view.
              </p>
              {isSubcontractorLikeRole(authRole as UserRole) ? (
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', color: 'var(--text-faint)', maxWidth: '100%' }}>
                  You are assigned on this job.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          style={{
            marginTop: '1rem',
            display: paneMode || phoneCrew ? 'none' : 'flex',
            justifyContent: 'flex-end',
            width: '100%',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.35rem 0.65rem',
              fontSize: '0.875rem',
              background: 'var(--bg-muted)',
              border: '1px solid var(--border-strong)',
              borderRadius: 4,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Close
          </button>
        </div>
        </div>
        </div>
        {phoneCrewBar ? <JobWindowActionBar buttons={crewBar} onPress={onCrewBarPress} safeAreaBottom={false} standsDown={jobWindowBarStandsDown({ more: crewSheetOpen, note: noteSheetOpen })} /> : null}
        {/* The Note sheet on a phone, in either window: outside the pane's hidden body, so the tabbed
            window's Note opens it from any tab. It draws itself at the top of the page, clear of the body that scrolls,
            and tags a teammate as the Activity composer does (punch list #363). */}
        {phoneCrew && crewSheetOpen ? <JobWindowMoreSheet title={modalTitleParts.name} rows={crewRows} onPress={(key) => (key === 'legend' ? undefined : sheetPress(key))} onClose={() => setCrewSheetOpen(false)} /> : null}
        {narrowViewport ? (
          <JobWindowNoteSheet
            open={noteSheetOpen}
            draft={threadNotes.draft}
            onDraftChange={threadNotes.setDraft}
            submitting={threadNotes.submitting}
            onSave={async (tagged) => {
              const ok = await threadNotes.submitNote(tagged)
              if (ok) setNoteSheetSaves((n) => n + 1)
              return ok
            }}
            onClose={() => setNoteSheetOpen(false)}
            tagJobId={fullJob?.id ?? null}
            canTag={threadNotes.canPost && canTagInJobNotes(authRole)}
          />
        ) : null}
      </div>

      {addLinkTarget ? (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem', zIndex: 1006 }}
          role="presentation"
          onClick={(e) => {
            e.stopPropagation()
            if (!addLinkSaving) setAddLinkTarget(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Add ${addLinkTarget.label} link`}
            style={{ background: 'var(--surface)', borderRadius: 8, width: 'min(94vw, 420px)', padding: '1rem 1.1rem', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', display: 'grid', gap: '0.6rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: 0, color: 'var(--text-strong)', fontSize: '1rem' }}>Add {addLinkTarget.label} link</h3>
            <input
              type="url"
              value={addLinkUrl}
              onChange={(e) => setAddLinkUrl(e.target.value)}
              placeholder="https://…"
              aria-label={`${addLinkTarget.label} link URL`}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveAddLink()
                // Esc closes just this dialog; preventDefault tells Job Detail's listener it was handled.
                if (e.key === 'Escape' && !addLinkSaving) {
                  e.preventDefault()
                  setAddLinkTarget(null)
                }
              }}
              style={{ width: '100%', padding: '0.45rem 0.55rem', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.5rem' }}>
              {addLinkTarget.field === 'google_drive_link' ? (
                <button
                  type="button"
                  onClick={() =>
                    openInExternalBrowser(
                      'https://drive.google.com/drive/folders/1cOTvZrJFTUlxTiUMoESdMtTRvQgxft60?usp=drive_link',
                    )
                  }
                  title="Open the Company Customers folder in Drive to find this customer's folder"
                  style={{ padding: '0.35rem 0.5rem', fontSize: '0.8125rem', border: 'none', background: 'none', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', marginRight: 'auto' }}
                >
                  Company Customers
                </button>
              ) : (
                <span style={{ marginRight: 'auto', display: 'inline-flex', gap: '0.5rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() =>
                      openInExternalBrowser(
                        'https://drive.google.com/drive/folders/1cOTvZrJFTUlxTiUMoESdMtTRvQgxft60?usp=drive_link',
                      )
                    }
                    title="Open the Company Customers folder in Drive"
                    style={{ padding: '0.35rem 0.25rem', fontSize: '0.8125rem', border: 'none', background: 'none', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer' }}
                  >
                    Company
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const drive = (fullJob ?? limitedJob)?.google_drive_link?.trim() ?? ''
                      if (drive) openInExternalBrowser(drive)
                      else {
                        setStackedFilesUrl('')
                        setStackedAddFilesOpen(true)
                      }
                    }}
                    title={
                      ((fullJob ?? limitedJob)?.google_drive_link?.trim() ?? '') !== ''
                        ? "Open this job's Customer Files folder"
                        : 'No Customer Files link yet — add one first'
                    }
                    style={{ padding: '0.35rem 0.25rem', fontSize: '0.8125rem', border: 'none', background: 'none', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer' }}
                  >
                    Customer
                  </button>
                </span>
              )}
              <button
                type="button"
                disabled={addLinkSaving}
                onClick={() => setAddLinkTarget(null)}
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-700)', cursor: addLinkSaving ? 'not-allowed' : 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={addLinkSaving}
                onClick={() => void saveAddLink()}
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.875rem', fontWeight: 600, border: 'none', borderRadius: 4, background: '#2563eb', color: 'white', cursor: addLinkSaving ? 'not-allowed' : 'pointer' }}
              >
                {addLinkSaving ? 'Saving…' : 'Save link'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {stackedAddFilesOpen ? (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem', zIndex: 1007 }}
          role="presentation"
          onClick={(e) => {
            e.stopPropagation()
            if (!stackedFilesSaving) setStackedAddFilesOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add Customer Files link"
            style={{ background: 'var(--surface)', borderRadius: 8, width: 'min(94vw, 420px)', padding: '1rem 1.1rem', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', display: 'grid', gap: '0.6rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: 0, color: 'var(--text-strong)', fontSize: '1rem' }}>Add Customer Files link</h3>
            <input
              type="url"
              value={stackedFilesUrl}
              onChange={(e) => setStackedFilesUrl(e.target.value)}
              placeholder="https://…"
              aria-label="Customer Files link URL"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveStackedFilesLink()
              }}
              style={{ width: '100%', padding: '0.45rem 0.55rem', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() =>
                  openInExternalBrowser(
                    'https://drive.google.com/drive/folders/1cOTvZrJFTUlxTiUMoESdMtTRvQgxft60?usp=drive_link',
                  )
                }
                title="Open the Company Customers folder in Drive to find this customer's folder"
                style={{ padding: '0.35rem 0.5rem', fontSize: '0.8125rem', border: 'none', background: 'none', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', marginRight: 'auto' }}
              >
                Company Customers
              </button>
              <button
                type="button"
                disabled={stackedFilesSaving}
                onClick={() => setStackedAddFilesOpen(false)}
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-700)', cursor: stackedFilesSaving ? 'not-allowed' : 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={stackedFilesSaving}
                onClick={() => void saveStackedFilesLink()}
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.875rem', fontWeight: 600, border: 'none', borderRadius: 4, background: '#2563eb', color: 'white', cursor: stackedFilesSaving ? 'not-allowed' : 'pointer' }}
              >
                {stackedFilesSaving ? 'Saving…' : 'Save link'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {writeUpChangeOpen && jobId ? (
        <QuickEstimateWizard open initialJobId={jobId} zIndex={1100} onClose={() => setWriteUpChangeOpen(false)} />
      ) : null}
      {jobCalendarOpen && fullJob ? (
        <JobCalendarModal
          job={fullJob}
          onClose={() => setJobCalendarOpen(false)}
          canOpenJobScheduleModal={showWeekDispatchButton}
          onOpenSchedule={(selectedYmd) => {
            setDetailScheduleInitialDate(selectedYmd)
            setDetailScheduleModalOpen(true)
          }}
          onOpenWeekDispatch={(selectedYmd) => {
            setJobCalendarOpen(false)
            handleOpenWeekDispatch(selectedYmd)
          }}
        />
      ) : null}
      {detailScheduleModalOpen && fullJob ? (
        <ScheduleJobModal
          key={fullJob.id}
          open
          onClose={() => {
            setDetailScheduleModalOpen(false)
            setDetailScheduleInitialDate(null)
          }}
          jobId={fullJob.id}
          jobTitle={`${(fullJob.hcp_number ?? '').trim() || '—'} · ${(fullJob.job_name ?? '').trim() || 'Job'}`}
          teamMembers={(fullJob.team_members ?? []).map((tm) => ({
            user_id: tm.user_id,
            name: tm.users?.name ?? null,
          }))}
          initialWorkDate={detailScheduleInitialDate}
        />
      ) : null}
      {reportsModalOpen && fullJob ? (
        <JobReportsModal
          open
          onClose={() => setReportsModalOpen(false)}
          jobId={fullJob.id}
          hcpNumber={fullJob.hcp_number}
          jobName={fullJob.job_name}
          jobAddress={fullJob.job_address}
          authUserId={authUser?.id ?? null}
          userRole={authRole as UserRole | null}
          zIndex={1100}
        />
      ) : null}
      {leaveReportOpen && jobForLines ? (
        // Leave Report from the window (v2.5688): the same per-job form the reports list opens, over the pane;
        // a save reloads the feed (the report on top, the Reports pill's count) and the job (its percent, the box).
        // The crew's plain window holds the limited row (punch list #189, PR 4), which names the job the same way;
        // a same-job reload keeps the row, so the form never unmounts under a tech's typing.
        <AdditionalReportModal
          open
          onClose={() => setLeaveReportOpen(false)}
          overlayZIndex={1110}
          onSaved={() => {
            setLeaveReportOpen(false)
            threadNotes.reload()
            setCrewStageRev((r) => r + 1)
            void loadDetail()
          }}
          authUserId={authUser?.id ?? null}
          userRole={authRole as UserRole | null}
          jobId={jobForLines.id}
          hcpNumber={jobForLines.hcp_number}
          jobName={jobForLines.job_name}
          jobAddress={jobForLines.job_address}
        />
      ) : null}
      {photosWindowOpen && fullJob ? (
        <JobPhotosWindowLazy
          job={{ id: fullJob.id, hcp_number: fullJob.hcp_number, click_number: fullJob.click_number, job_name: fullJob.job_name, job_address: fullJob.job_address, google_drive_link: fullJob.google_drive_link, job_pictures_link: fullJob.job_pictures_link }}
          onClose={() => {
            setPhotosWindowOpen(false)
            setPhotosRev((r) => r + 1)
          }}
        />
      ) : photosWindowOpen && limitedJob ? (
        // The crew's window (punch list #355, the crew half): the banner's Add a photo opens the same window on the limited row.
        <JobPhotosWindowLazy
          job={{ id: limitedJob.id, hcp_number: limitedJob.hcp_number, click_number: null, job_name: limitedJob.job_name, job_address: limitedJob.job_address, google_drive_link: limitedJob.google_drive_link, job_pictures_link: limitedJob.job_pictures_link }}
          onClose={() => {
            setPhotosWindowOpen(false)
            setPhotosRev((r) => r + 1)
          }}
        />
      ) : null}
      {paidEmailModalOpen && jobId ? (
        <PaidJobEmailSendModal
          jobId={jobId}
          jobLabel={modalTitle}
          jobStatus={fullJob?.status ?? null}
          onClose={() => setPaidEmailModalOpen(false)}
        />
      ) : null}
      {supplyHouseShareOpen && fullJob ? (
        <SupplyHouseShareModal
          open
          job={fullJob}
          onClose={() => {
            setSupplyHouseShareOpen(false)
            setJobAccountSharesKey((k) => k + 1)
          }}
        />
      ) : null}
    </div>
  )
}
