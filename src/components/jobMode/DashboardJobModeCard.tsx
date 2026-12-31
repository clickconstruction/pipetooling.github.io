import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { supabase } from '../../lib/supabase'
import { useRealtimeChannel } from '../../hooks/useRealtimeChannel'
import { useUpdateFocusOpenerBridge } from '../../contexts/UpdateFocusOpenerBridgeContext'
import { useLedgerDisplayPrefixes } from '../../contexts/LedgerDisplayPrefixContext'
import {
  effectiveJobLedgerNumber,
  formatJobLedgerNumberLabel,
  resolveJobLedgerPrefix,
} from '../../lib/ledgerDisplayPrefixes'
import { getBidServiceTypeTag } from '../../utils/unifiedJobBidSearch'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { companyWeekStartSundayContaining, denverCalendarDayKey, getDefaultWeekRange } from '../../utils/dateUtils'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { rereadJobsClosedToMe, useJobsClosedToMe, useJobsLockedInLists } from '../../hooks/useJobsClosedToMe'
import { clockJobHasNoNumber, clockJobInHand } from '../../lib/jobMode/clockJobInHand'
import { JobPapersGate, LockedJobLine } from '../jobs/JobPapersGate'
import { JobPapersGateModal } from '../jobs/JobPapersGateModal'
import { isAssistantLike } from '../../lib/subcontractorLikeRole'
import { useMySubPortalAddress } from '../../hooks/useMySubPortalAddress'
import { JobCalendarModal } from '../jobs/JobCalendarModal'
import type { JobCalendarJobIdentity } from '../../lib/jobCalendarModal'
import {
  pickCurrentAndNextScheduleBlock,
  type JobModeScheduleBlock,
} from '../../lib/jobModePickCurrentNext'
import { buildJobModeDayRail, type JobModeDayRailRow } from '../../lib/jobModeDayRail'
import { fillScheduledJobLabels, type ScheduledJobLabelSource } from '../../lib/jobMode/scheduledJobLabels'
import { jobNameWithPlainDates } from '../../lib/jobNameDate'
import { OnMyWaySheet, type OnMyWayDestination } from './OnMyWaySheet'
import { ImHereSheet } from './ImHereSheet'
import { legOf, legWords, type TravelFacts } from '../../lib/jobMode/onMyWay'
import { supabaseOnMyWayIo } from '../../lib/jobModeOnMyWayIo'
import { outbox } from '../../lib/offline/outboxState'
import { pendingClockIn } from '../../hooks/useOutbox'
import { isPressSessionId, pressSessionId } from '../../lib/offline/pendingSession'
import { JobHandoff } from '../jobHandoff/Handoff'
import JobModeDetailsSection from './JobModeDetailsSection'
import JobModeChangesLine from './JobModeChangesLine'
import { DeliveryRecovery } from '../materials/DeliveryInventory'
import { supabaseDeliveryArrivalIo } from '../../lib/materials/deliveryArrivalIo'
import DeliveryArrivalSheet from '../materials/DeliveryArrivalSheet'
import { useMyJobChanges } from '../../hooks/useMyJobChanges'
import { useJobDetailModal } from '../../contexts/JobDetailModalContext'
import { unseenChangeCount } from '../../lib/jobChanges/changeReceiptLines'
import { JobModeArrivalCheck } from './JobModeArrivalCheck'
import { useToastContext } from '../../contexts/ToastContext'
import { useQuickEstimateDoor } from '../../hooks/useQuickEstimateDoor'
import { canHandThePhone, goToSigningPage, handPhoneDoorText, handPhoneState, openInPersonSigning, type HandPhoneState } from '../../lib/jobs/jobContractInPerson'
import { QuickEstimateWizard } from '../estimates/QuickEstimateWizard'
import { WriteUpChangeGlyph } from '../dashboard/dashboardJobRowShared'
import { scheduleDispatchWeekUrl } from '../../lib/scheduleDispatchDayLink'
import { jobModeMessagesOffered } from '../../lib/messages/jobBox'
import { MessageCustomerDoor } from './MessageCustomerDoor'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useNewPhoneLayout } from '../../hooks/useNewPhoneLayout'
import { JOB_CARD_FIRST_ROW_WORDS, JOB_CARD_ROW_WORDS, oneStopLineWords, oneStopToday, phoneJobCardOn } from '../../lib/phoneLayout/jobCard'
import { setFoldedJobId } from '../../lib/phoneLayout/foldedJob'
import { directionsUrlForAddress } from '../../lib/directionsUrl'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { CardRow, MySpendPress } from './JobModePhoneCardParts'
import { CARD_PRESS, recordCardPress } from './jobModePhoneCardLook'
import FieldPctUpdateModal from '../dashboard/FieldPctUpdateModal'
import {
  buildJobModePressBar,
  clockOutOffered,
  DAY_PRESS_COLORS,
  DAY_PRESS_TEXT,
  JOB_MODE_PRESS_WORDS,
  LEAVE_REPORT_BLUE,
  pickJobModeDayPress,
  jobModeBreakOffered,
  turnawayOffered,
  type PressBarButtonId,
} from '../../lib/jobMode/pressBar'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { JobModePressBar } from './JobModePressBar'
import { JobModeOnBreak } from './JobModeOnBreak'
import { JobModeBidsPress, JobModeBidsWindow } from './JobModeBidsPress'
import { useJobModeBids } from '../../hooks/useJobModeBids'
import { useClockBreakDoor } from '../../contexts/ClockBreakDoorContext'
import { BREAK_LABEL, BREAK_TITLE } from '../../lib/clock/clockBreak'
import { JobModeShortRow } from './JobModeShortRow'
import { JOB_MODE_SHORT_WORDS } from '../../lib/jobMode/jobModeShort'
import SuperintendentCard from './SuperintendentCard'
import { paceNextStopJobId } from '../../lib/jobMode/paceNextStop'
import { useKeptRead } from '../../hooks/useKeptRead'
import { useCrewJobHolds } from '../../hooks/useCrewJobHolds'
import { useJobRunningLowCount } from '../../hooks/useJobRunningLow'
import { useJobDeliveries } from '../../hooks/useJobDeliveries'
import { arrivesTodayPart } from '../../lib/materials/deliveriesByDay'
import { ITS_HERE } from '../../lib/materials/deliveryArrival'
import { crewHoldPart } from '../../lib/gc/crewJobHolds'
import { changeOrderHoldCrewWords } from '../../lib/gc/holdCrewWords'
import { runningLowPart } from '../../lib/materials/runningLowDoor'
import { useSiteDoorFacts } from '../../hooks/useSiteDoorFacts'
import { siteBoxDoorHref, siteBoxDoorWords, siteDoorNews } from '../../lib/materials/siteBoxCount'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { PHONE_DAY_KEPT_LEAD, READING_AGAIN_WORDS } from '../../lib/keptRead'
import { KeptReadStamp } from '../KeptReadStamp'
import {
  JOB_MODE_KEPT_SCOPES,
  buildJobModeKeptRows,
  jobModeKeptKey,
  jobModeKeptRowIsValid,
  unpackJobModeKeptRows,
  type JobModeKeptRow,
} from '../../lib/jobMode/keptDay'
import { RailMachineStops } from '../machines/MachineStops'
import { JobModeTrip } from '../trips/JobModeTrip'

type LeaveReportJobPick = {
  id: string
  hcpNumber: string
  jobName: string
  jobAddress: string
}

type Props = {
  userId: string
  /** Mounts AdditionalReportModal in Dashboard. */
  onLeaveReport: (job: LeaveReportJobPick) => void
  /** Mounts TurnawayModal in Dashboard (client not home / site not ready). */
  onTurnaway: (job: LeaveReportJobPick) => void
  /** False for salaried users — their sessions auto-materialize, no manual clock-out. */
  canClockOut: boolean
  /**
   * The jobs the Dashboard already read for this person through definer reads (team, ready to bill, a
   * superintendent's projects). A visit whose own job read came back empty takes its labels from here
   * (`lib/jobMode/scheduledJobLabels.ts`): a superintendent cannot read a job they never clocked onto.
   */
  knownJobs?: readonly ScheduledJobLabelSource[]
  /**
   * The short Job Mode page (punch list #384): the card's lower half sits behind **Open this job**, a fold in
   * place over the same components, and the pace card behind its one line. The rail, the press bar and every
   * sheet are as they are without it.
   */
  short?: boolean
}

type OpenSessionState = {
  id: string
  jobLedgerId: string | null
  bidId: string | null
} | null

type CurrentClockJobInfo = {
  id: string
  hcp_number: string | null
  click_number: string | null
  job_name: string | null
  job_address: string | null
  service_type_id: string | null
}

type CurrentClockBidInfo = {
  id: string
  bid_number: string | null
  project_name: string | null
  service_type_id: string | null
}

const cardWrap: CSSProperties = {
  width: '100%',
  margin: '0 auto 0.75rem',
  background: 'var(--surface)',
  border: '1px solid var(--border-strong)',
  borderRadius: 12,
  padding: '1rem',
  boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.85rem',
}

const headerWrap: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '0.25rem',
  textAlign: 'center',
}

const headerNum: CSSProperties = {
  fontSize: '1.4rem',
  fontWeight: 800,
  color: 'var(--text-gray-800)',
  lineHeight: 1.1,
}

const headerNumNameSep: CSSProperties = {
  margin: '0 0.45rem',
  fontWeight: 400,
  color: 'var(--text-faint)',
}

const headerName: CSSProperties = {
  fontSize: '1.05rem',
  fontWeight: 600,
  color: 'var(--text-gray-800)',
  lineHeight: 1.2,
}

const headerAddr: CSSProperties = {
  fontSize: '0.875rem',
  color: 'var(--text-600)',
  lineHeight: 1.2,
}

const headerStatusLine: CSSProperties = {
  fontSize: '0.8125rem',
  color: 'var(--text-muted)',
  marginTop: '0.15rem',
}

/** The leg's line under the header (v2.5573): on the way in the clock's green, on site in the ink. */
const onTheWayLine: CSSProperties = { ...headerStatusLine, color: 'var(--text-green-700)', fontWeight: 700 }
const onSiteLine: CSSProperties = { ...headerStatusLine, color: 'var(--text-strong)', fontWeight: 600 }

const buttonRow: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '0.6rem',
}

const bigButtonBase: CSSProperties = {
  width: '100%',
  minHeight: 92,
  padding: '0.85rem',
  borderRadius: 12,
  border: 'none',
  fontSize: '1.05rem',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  lineHeight: 1.15,
  textAlign: 'center',
  whiteSpace: 'pre-line',
}

const leaveReportBtn: CSSProperties = {
  ...bigButtonBase,
  background: LEAVE_REPORT_BLUE,
  color: 'white',
}

const nextJobBtn: CSSProperties = {
  ...bigButtonBase,
  background: DAY_PRESS_COLORS.green,
  color: 'white',
}

/** I'm here, the big button while on the way (v2.5573), in the blue of a thing to press once. */
const imHereBtn: CSSProperties = {
  ...bigButtonBase,
  background: DAY_PRESS_COLORS.blue,
  color: 'white',
}

/** The manual Clock In (no schedule, nothing running) wears the app's clock-in orange, like the visible clock button (v2.3193). */
const manualClockInBtn: CSSProperties = {
  ...bigButtonBase,
  background: DAY_PRESS_COLORS.orange,
  color: DAY_PRESS_TEXT.orange,
}

const turnawayBtn: CSSProperties = {
  ...bigButtonBase,
  gridColumn: '1 / -1',
  minHeight: 56,
  fontSize: '0.95rem',
  background: '#d97706',
  color: 'white',
}

const wrapUpBtn: CSSProperties = {
  ...bigButtonBase,
  background: DAY_PRESS_COLORS.red,
  color: 'white',
}

const disabledBtnOverlay: CSSProperties = {
  background: DEAD_PRESS_FILL,
  color: DEAD_PRESS_TEXT,
  cursor: 'not-allowed',
}

/** A quiet link under the card's buttons, as a 44 px press on a phone (punch list #189, PR 2; the height's one source since PR 3). */
const quietLinkPhone: CSSProperties = {
  minHeight: PHONE_PRESS_MIN_HEIGHT,
}

/** The job's own doors under its address: Job calendar and Materials on site, one row of presses (the owner's pick of 2026-11-20). */
const jobDoorsRow: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.4rem',
  margin: '-0.2rem 0 0',
}

const jobDoorPress: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.3rem',
  minHeight: 30,
  padding: '0.2rem 0.7rem',
  border: '1px solid var(--border)',
  borderRadius: 999,
  background: 'var(--surface)',
  cursor: 'pointer',
  color: 'var(--text-link)',
  fontFamily: 'inherit',
  fontSize: '0.75rem',
  fontWeight: 600,
}

const jobDoorPressPhone: CSSProperties = { ...jobDoorPress, minHeight: 36 }

/** The line under the job's doors: what on the site wants a hand. Small, centred, and drawn only when there is news. */
const jobDoorNews: CSSProperties = {
  margin: '-0.3rem 0 0',
  textAlign: 'center',
  fontSize: '0.75rem',
  color: 'var(--text-muted)',
  lineHeight: 1.35,
}

/** Boxes due a count read amber, as they do on the office's page. */
const jobDoorNewsDue: CSSProperties = { color: 'var(--text-amber-800)' }

/** The count on the Materials on site press: how many cages and boxes stand on the job's site. */
const jobDoorCount: CSSProperties = {
  minWidth: '1.3rem',
  padding: '0 0.35rem',
  borderRadius: 999,
  background: 'var(--bg-blue-tint)',
  color: 'var(--text-blue-700)',
  fontSize: '0.7rem',
  fontWeight: 700,
  fontVariantNumeric: 'tabular-nums',
  textAlign: 'center',
}

const quietClockOutBtn: CSSProperties = {
  alignSelf: 'center',
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  color: 'var(--text-muted)',
  fontSize: '0.8125rem',
  fontWeight: 600,
  textDecoration: 'underline',
  textUnderlineOffset: 3,
  padding: '0.1rem 0.4rem',
}

/** The quiet clock presses on one line at a desk: Break, then Clock out. */
const quietClockRow: CSSProperties = {
  alignSelf: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: '0.75rem',
}

const railWrap: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
}

const railTitle: CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'var(--text-faint)',
  marginBottom: '0.15rem',
}

const railRowBase: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  width: '100%',
  textAlign: 'left',
  padding: '0.4rem 0.45rem',
  borderRadius: 8,
  border: 'none',
  background: 'none',
  color: 'var(--text-gray-800)',
  fontSize: '0.86rem',
}

const railDotBase: CSSProperties = {
  width: 16,
  height: 16,
  borderRadius: '50%',
  flexShrink: 0,
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 10,
  fontWeight: 800,
  lineHeight: 1,
}

const railTimeStyle: CSSProperties = {
  color: 'var(--text-muted)',
  fontSize: '0.78rem',
  fontVariantNumeric: 'tabular-nums',
  flexShrink: 0,
  width: 58,
}

const railFlagStyle: CSSProperties = {
  fontSize: '0.66rem',
  fontWeight: 700,
  letterSpacing: '0.04em',
  flexShrink: 0,
}

/** The rail under the new phone layout: a row a thumb can hit, and no words under 12 px. */
const railRowRoomy: CSSProperties = { ...railRowBase, minHeight: 44, fontSize: '0.875rem' }
const railTitleRoomy: CSSProperties = { ...railTitle, fontSize: '0.75rem' }
const railFlagRoomy: CSSProperties = { ...railFlagStyle, fontSize: '0.75rem' }

const errorRow: CSSProperties = {
  fontSize: '0.8125rem',
  textAlign: 'center',
}

function safeTrim(s: string | null | undefined): string {
  return (s ?? '').trim()
}

export default function DashboardJobModeCard({ userId, onLeaveReport, onTurnaway, canClockOut, knownJobs, short = false }: Props) {
  // The short page's fold over the card's lower half. It closes again when the job on the card changes.
  const [shortJobOpen, setShortJobOpen] = useState<string | null>(null)
  const { prefixMap } = useLedgerDisplayPrefixes()
  const navigate = useNavigate()
  const { user: authUser, role, profileName, readOnly } = useAuth()
  const { showToast } = useToastContext()
  const jobDetailModal = useJobDetailModal()
  const myChanges = useMyJobChanges(userId, 'every job')
  /** A phone (punch list #189, PR 2): the day's press leaves the card for the bar pinned above the tab bar. */
  const phone = useNarrowViewport640()
  /** The new phone layout's switch (`lib/phoneLayout`): on, the press bar's buttons share one row and the card is laid out for a thumb. */
  const newPhoneLayout = useNewPhoneLayout()
  // SP-2 (v2.3067): a sub or helper with a login reaches their own statement from here.
  const myStatement = useMySubPortalAddress(role === 'subcontractor' || role === 'helpers')
  // Same planner pool as Stages' canOpenJobScheduleModal — gates the calendar's week-dispatch link.
  const canOpenWeekDispatch =
    role === 'dev' || role === 'master_technician' || isAssistantLike(role) || role === 'superintendent'
  const [jobCalendarOpen, setJobCalendarOpen] = useState(false)
  // Service-type names by id, for the trade-tag job label ("PLUM 902") in the header.
  const [serviceTypeNames, setServiceTypeNames] = useState<Record<string, string>>({})
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const { data } = await supabase.from('service_types').select('id, name')
        if (cancelled) return
        const map: Record<string, string> = {}
        for (const r of (data ?? []) as Array<{ id: string; name: string | null }>) {
          if (r.name?.trim()) map[r.id] = r.name.trim()
        }
        setServiceTypeNames(map)
      } catch {
        // fall back to the ledger-prefix label
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])
  const { requestOpenUpdateFocus, applyUpdateFocusDirect, requestClockOut, registerOnMyWayOpener, subscribeSessionChanges } = useUpdateFocusOpenerBridge()
  // The break's door (punch list #473, step 3): the clock bar is out of sight on Job Mode, so the card draws Break and the break in hand, and asks the bar.
  const breakDoor = useClockBreakDoor()

  const [workDateYmd, setWorkDateYmd] = useState<string>(() => denverCalendarDayKey(Date.now()))
  const [loading, setLoading] = useState(true)
  /** The day's failed read with its class: a lost signal offers Retry and reads again when it comes back (v2.5962). */
  const [error, setError] = useState<OfflineRecoveryLastError | null>(null)
  const [scheduleBlocks, setScheduleBlocks] = useState<JobModeScheduleBlock[]>([])
  const [openSession, setOpenSession] = useState<OpenSessionState>(null)
  const [currentJobInfoRead, setCurrentJobInfo] = useState<CurrentClockJobInfo | null>(null)
  // Papers before a job opens (step 3): a job this person still owes a paper on shows its number and a lock here,
  // never its name or address, and its details give way to the prompt. `papersJob` is the job whose prompt is open.
  const { closed: closedJobs } = useJobsClosedToMe()
  // The names stay for the office, whose lock is the prompt alone (call 8).
  const maskedJobs = useJobsLockedInLists(role)
  const [papersJob, setPapersJob] = useState<string | null>(null)
  // A job that locked while its row could not be read is still the job in hand (finding 10): `clockJobInHand`.
  const currentJobInfo = useMemo(() => clockJobInHand(currentJobInfoRead, openSession?.jobLedgerId, maskedJobs), [currentJobInfoRead, openSession?.jobLedgerId, maskedJobs])
  const [currentBidInfo, setCurrentBidInfo] = useState<CurrentClockBidInfo | null>(null)
  /** Jobs with a closed clock session today — drives the rail's ✓s and the unvisited-aware picker. */
  const [visitedJobIds, setVisitedJobIds] = useState<ReadonlySet<string>>(new Set())

  /** On my way (v2.5573): the sheet, with the job it opens on; I'm here: the arrival's sheet on the open session. */
  const [onMyWay, setOnMyWay] = useState<{ initialJobId: string | null } | null>(null)
  const [imHere, setImHere] = useState(false)
  /** The open session's two stamps (null before the push, or on a row with none) and the minute the header reads them at. */
  const [travelFacts, setTravelFacts] = useState<TravelFacts | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const onMyWayIo = useMemo(() => supabaseOnMyWayIo(), [])

  const reloadGenRef = useRef(0)

  const reload = useCallback(async () => {
    if (!userId) return
    const gen = ++reloadGenRef.current
    setLoading(true)
    setError(null)
    try {
      const today = denverCalendarDayKey(Date.now())
      setWorkDateYmd(today)

      const [blocksRaw, openRaw, visitedRaw] = await Promise.all([
        withSupabaseRetry(
          async () =>
            supabase
              .from('job_schedule_blocks')
              .select(
                'id, job_id, time_start, time_end, jobs_ledger(hcp_number, click_number, job_name, job_address, service_type_id)',
              )
              .eq('assignee_user_id', userId)
              .eq('work_date', today)
              .order('time_start', { ascending: true }),
          'load schedule',
        ),
        withSupabaseRetry(
          async () =>
            supabase
              .from('clock_sessions')
              .select('id, job_ledger_id, bid_id')
              .eq('user_id', userId)
              .is('clocked_out_at', null)
              .is('rejected_at', null)
              .is('revoked_at', null)
              .order('clocked_in_at', { ascending: false })
              .limit(1)
              .maybeSingle(),
          'load clock session',
        ),
        withSupabaseRetry(
          async () =>
            supabase
              .from('clock_sessions')
              .select('job_ledger_id')
              .eq('user_id', userId)
              .eq('work_date', today)
              .not('clocked_out_at', 'is', null)
              .not('job_ledger_id', 'is', null)
              .is('rejected_at', null)
              .is('revoked_at', null),
          'load clock history',
        ),
      ])
      if (gen !== reloadGenRef.current) return

      const blocksList: JobModeScheduleBlock[] = []
      for (const r of (blocksRaw ?? []) as Array<{
        id: string
        job_id: string
        time_start: string
        time_end: string
        jobs_ledger: {
          hcp_number: string | null
          click_number: string | null
          job_name: string | null
          job_address: string | null
          service_type_id: string | null
        } | null
      }>) {
        if (!r?.id || !r?.job_id) continue
        const jl = r.jobs_ledger
        blocksList.push({
          id: r.id,
          job_id: r.job_id,
          time_start: r.time_start,
          time_end: r.time_end,
          hcp_number: jl?.hcp_number ?? null,
          click_number: jl?.click_number ?? null,
          job_name: jl?.job_name ?? null,
          job_address: jl?.job_address ?? null,
          service_type_id: jl?.service_type_id ?? null,
        })
      }
      setScheduleBlocks(blocksList)

      const visitedSet = new Set<string>()
      for (const r of (visitedRaw ?? []) as Array<{ job_ledger_id: string | null }>) {
        if (r?.job_ledger_id) visitedSet.add(r.job_ledger_id)
      }
      setVisitedJobIds(visitedSet)

      const openRow = (openRaw ?? null) as
        | { id: string; job_ledger_id: string | null; bid_id: string | null }
        | null
      // A clock-in still on the phone (punch list #163 PR 2): the card is clocked in on it until it lands,
      // its leg from the press, so On site since 7:58 reads right with no signal.
      const pending = openRow ? null : pendingClockIn(outbox.presses())
      const open = openRow ?? (pending ? { id: pressSessionId(pending.id), job_ledger_id: pending.payload.jobLedgerId, bid_id: pending.payload.bidId } : null)
      if (openRow) {
        setOpenSession({ id: openRow.id, jobLedgerId: openRow.job_ledger_id, bidId: openRow.bid_id })
        // The two stamps (v2.5573), read apart and fail-soft so a client ahead of the push still draws the card.
        const facts = await onMyWayIo.loadTravelFacts(openRow.id).catch(() => null)
        if (gen === reloadGenRef.current) setTravelFacts(facts)
      } else if (pending && open) {
        const at = new Date(pending.pressedAt).toISOString()
        setOpenSession({ id: open.id, jobLedgerId: open.job_ledger_id, bidId: open.bid_id })
        setTravelFacts({ travelStartedAt: pending.payload.travel === 'on-the-way' ? at : null, arrivedAt: pending.payload.travel === 'on-site' ? at : null })
      } else {
        setOpenSession(null)
        setTravelFacts(null)
      }

      const sessionJobId = open?.job_ledger_id ?? null
      const sessionBidId = open?.bid_id ?? null

      // Fetch the current focus's display fields if it isn't on today's schedule.
      if (sessionJobId) {
        const onSchedule = blocksList.find((b) => b.job_id === sessionJobId)
        if (onSchedule) {
          setCurrentJobInfo({
            id: sessionJobId,
            hcp_number: onSchedule.hcp_number,
            click_number: onSchedule.click_number,
            job_name: onSchedule.job_name,
            job_address: onSchedule.job_address,
            service_type_id: onSchedule.service_type_id,
          })
        } else {
          try {
            const jl = await withSupabaseRetry(
              async () =>
                supabase
                  .from('jobs_ledger')
                  .select('id, hcp_number, click_number, job_name, job_address, service_type_id')
                  .eq('id', sessionJobId)
                  .maybeSingle(),
              'job mode load off-schedule job info',
            )
            const j = (jl ?? null) as CurrentClockJobInfo | null
            if (gen === reloadGenRef.current) setCurrentJobInfo(j)
          } catch {
            if (gen === reloadGenRef.current) setCurrentJobInfo(null)
          }
        }
      } else {
        setCurrentJobInfo(null)
      }

      if (sessionBidId) {
        try {
          const br = await withSupabaseRetry(
            async () =>
              supabase
                .from('bids')
                .select('id, bid_number, project_name, service_type_id')
                .eq('id', sessionBidId)
                .maybeSingle(),
            'job mode load bid info',
          )
          const b = (br ?? null) as CurrentClockBidInfo | null
          if (gen === reloadGenRef.current) setCurrentBidInfo(b)
        } catch {
          if (gen === reloadGenRef.current) setCurrentBidInfo(null)
        }
      } else {
        setCurrentBidInfo(null)
      }
    } catch (e) {
      if (gen !== reloadGenRef.current) return
      setError(recoveryFailureFromError(e, "Couldn't load today's jobs"))
    } finally {
      if (gen === reloadGenRef.current) setLoading(false)
    }
  }, [userId, onMyWayIo])

  useEffect(() => {
    void reload()
  }, [reload])

  // A queued clock press landed, was refused or was dropped (punch list #163 PR 2): read the day again.
  // A try that failed changes nothing here, so a lost signal never has the card re-reading every 30 s.
  const outboxSignatureRef = useRef('')
  useEffect(() => {
    if (!userId) return
    const signature = () =>
      outbox
        .presses()
        .filter((p) => p.kind === 'clock-in' || p.kind === 'clock-out')
        .map((p) => `${p.id}:${p.state === 'waiting' || p.state === 'sending' ? 'w' : p.state}`)
        .join('|')
    outboxSignatureRef.current = signature()
    return outbox.subscribe(() => {
      const next = signature()
      if (next === outboxSignatureRef.current) return
      outboxSignatureRef.current = next
      void reload()
    })
  }, [userId, reload])

  // The card's own press (punch list #189, PR 8): a clock-in, a job change or a clock-out through the clock button
  // reloads the card at once. The live run of 2026-10-27 found it keeping the clocked-in state after Wrap Up Day
  // until a reload, the realtime signal notwithstanding.
  useEffect(() => subscribeSessionChanges(() => void reload()), [subscribeSessionChanges, reload])

  // Realtime: refresh when this user's clock_sessions or job_schedule_blocks
  // change. Realtime only supports a single column filter per subscription, so
  // we scope schedule-block events to this user's assignee_user_id and accept
  // that other-day rows still trigger a refetch (which is fine — reload() reads
  // the current day's rows). clock_sessions is filtered to the user.
  const jobModeFilters = useMemo(
    () =>
      userId
        ? [
            { event: '*' as const, schema: 'public', table: 'clock_sessions', filter: `user_id=eq.${userId}` },
            { event: '*' as const, schema: 'public', table: 'job_schedule_blocks', filter: `assignee_user_id=eq.${userId}` },
          ]
        : [],
    [userId],
  )
  useRealtimeChannel(
    !!userId,
    `dashboard-job-mode-${userId ?? 'none'}`,
    jobModeFilters,
    () => {
      void reload()
    },
    { debounceMs: 400 },
  )

  // Roll the work date over at midnight without a page reload.
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
      const today = denverCalendarDayKey(Date.now())
      if (today !== workDateYmd) void reload()
    }, 60_000)
    return () => window.clearInterval(interval)
  }, [workDateYmd, reload])

  /**
   * The kept day (punch list #183 PR 3): the rail's facts kept on the device through `useKeptRead`,
   * keyed by the user and the day (`lib/jobMode/keptDay.ts`). While the day's first read runs the
   * hook hands back what this device last saw, so the card draws the header and the rail as read
   * at 7:52 AM under the stamp instead of *Loading Job Mode…*, with every press that acts on the
   * day held (`keptPress`, the bar's `held`). `loading` turns false only when every read of the
   * day landed, so a half day is never kept. A failed live read leaves the kept day up with the
   * stamp's Retry; the open session itself is never kept, the clock reads live.
   */
  const labeledBlocks = useMemo(() => fillScheduledJobLabels(scheduleBlocks, knownJobs), [scheduleBlocks, knownJobs])
  const rowsToKeep = useMemo(
    () => buildJobModeKeptRows({ blocks: labeledBlocks, currentJobId: openSession?.jobLedgerId ?? null, visitedJobIds }),
    [labeledBlocks, openSession?.jobLedgerId, visitedJobIds],
  )
  const kept = useKeptRead<JobModeKeptRow>(userId ? jobModeKeptKey(userId, workDateYmd) : null, rowsToKeep, {
    loading,
    scopes: JOB_MODE_KEPT_SCOPES,
    failed: error != null,
    rowIsValid: jobModeKeptRowIsValid,
  })
  const keptDay = useMemo(() => (kept.readAt != null && kept.rows ? unpackJobModeKeptRows(kept.rows) : null), [kept.readAt, kept.rows])
  /** The day on screen is the kept one: every press on it waits for the live read. */
  const held = keptDay != null
  /** The header and the rail draw: the live read landed, or the kept day stands in for it. */
  const dayOnScreen = !loading || held
  const keptBlocks = useMemo(() => (keptDay ? fillScheduledJobLabels(keptDay.blocks, knownJobs) : null), [keptDay, knownJobs])
  const dayBlocks = useMemo(() => {
    const blocks = keptBlocks ?? labeledBlocks
    return blocks.some((b) => maskedJobs.has(b.job_id)) ? blocks.map((b) => (maskedJobs.has(b.job_id) ? { ...b, job_name: null, job_address: null } : b)) : blocks
  }, [keptBlocks, labeledBlocks, maskedJobs])
  const dayVisited = keptDay ? keptDay.visitedJobIds : visitedJobIds
  const daySession = useMemo(
    () =>
      keptDay
        ? keptDay.currentJobId
          ? { jobLedgerId: keptDay.currentJobId, bidId: null }
          : null
        : openSession
          ? { jobLedgerId: openSession.jobLedgerId, bidId: openSession.bidId }
          : null,
    [keptDay, openSession],
  )

  const picked = useMemo(
    () =>
      pickCurrentAndNextScheduleBlock({
        blocks: dayBlocks,
        openSession: daySession,
        visitedJobIds: dayVisited,
      }),
    [dayBlocks, daySession, dayVisited],
  )

  const dayRail = useMemo(
    () =>
      buildJobModeDayRail({
        blocks: dayBlocks,
        currentJobId: daySession?.jobLedgerId ?? null,
        visitedJobIds: dayVisited,
      }),
    [dayBlocks, daySession?.jobLedgerId, dayVisited],
  )

  function jobNumberLabel(serviceTypeId: string | null, hcp: string | null, click: string | null): string {
    // Trade-tag label ("PLUM 902" / "ELEC 31" / "HVAC 12") matching other job
    // cards; ledger-prefix label ("JP902") when the service type is unknown.
    const stName = serviceTypeId ? serviceTypeNames[serviceTypeId] : undefined
    const tag = getBidServiceTypeTag(stName)?.tag ?? (stName ? stName.slice(0, 4) : null)
    if (tag) return `${tag.toUpperCase()} ${effectiveJobLedgerNumber(hcp, click) || '—'}`
    return formatJobLedgerNumberLabel(resolveJobLedgerPrefix(serviceTypeId, prefixMap), hcp, click)
  }

  /** Where the open session is (v2.5573): on the way, on site, or unmarked; its line under the header. */
  const leg = openSession?.jobLedgerId ? legOf(travelFacts) : 'unmarked'
  /** The clock-in is still on the phone (punch list #163 PR 2): the header says so beside the leg. */
  const sessionPending = openSession != null && isPressSessionId(openSession.id)
  const legTextLive = openSession?.jobLedgerId ? legWords(travelFacts, nowMs) : null
  const legText = sessionPending ? `${legTextLive ?? 'Clocked in'} · kept on the phone` : legTextLive
  const legLine = legText ? (
    <div style={leg === 'on-the-way' ? onTheWayLine : onSiteLine} data-testid="job-mode-leg">
      {legText}
    </div>
  ) : null

  // On this job now (punch list #494, PR 3): the reader's own changes not yet seen on the job the header names, with
  // Open to the job's window, where each is held until I saw it. A job still closed by its papers says nothing.
  const holdsOn = (jobId: string) => (jobId === jobCalendarTarget?.id ? crewHolds : [])
  // The loads due today or overdue on that job (punch list #502, PR 3b): the line counts them, and It's here opens the arrival sheet.
  const loadsOn = (jobId: string) => (jobId === jobCalendarTarget?.id ? jobDeliveries.loads : [])
  const changesLine = (jobId: string) =>
    maskedJobs.has(jobId) ? null : (
      <>
        <JobModeChangesLine
          changes={unseenChangeCount(myChanges.receipts, userId, jobId)}
          more={[arrivesTodayPart(loadsOn(jobId).length), jobId === jobCalendarTarget?.id ? runningLowPart(lowPartCount) : null, crewHoldPart(holdsOn(jobId))]}
          press={loadsOn(jobId).length > 0 ? { label: ITS_HERE, name: `${ITS_HERE}: say a delivery came`, onPress: () => setArrival({ jobId, ...arrivalViewer }) } : null}
          onOpen={jobDetailModal ? () => jobDetailModal.openJobDetail({ jobId }) : null}
        />
        {!arrivalJob && jobId === jobCalendarTarget?.id && authUser && !readOnly ? (
          <DeliveryRecovery key={authUser.id + ':' + jobId} userId={authUser.id} jobId={jobId} io={supabaseDeliveryArrivalIo} />
        ) : null}
        {/* What the held work waits on, in the words a trade's look-ahead says (punch list #507, PR 3b). No dollar figure. */}
        {holdsOn(jobId).map((hold, i) => (
          <div key={`${hold.status}-${i}`} role="note" data-testid="job-mode-hold" style={{ marginTop: 4, textAlign: 'center', fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-red-700)' }}>
            {changeOrderHoldCrewWords(hold)}
          </div>
        ))}
      </>
    )

  // Header content depends on state.
  function renderHeader() {
    // On the office job, or on no job, with a bid in the day: the day reads as its bids (punch list #469).
    if (bidsNow.header) {
      return (
        <div style={headerWrap}>
          <JobModeBidsPress header={bidsNow.header} nameStyle={headerNum} onPress={() => setBidsListOpen(true)} />
          <div style={headerAddr} data-testid="job-mode-bids-under">
            {bidsNow.header.under}
          </div>
          {legLine}
          {picked.state === 'on-off-schedule-job' && currentJobInfo ? <div style={headerStatusLine}>Not on today&rsquo;s schedule</div> : null}
        </div>
      )
    }
    // Clocked into a job that matches today's schedule.
    if (picked.currentBlock) {
      const cb = picked.currentBlock
      const num = jobNumberLabel(cb.service_type_id, cb.hcp_number, cb.click_number)
      return (
        <div style={headerWrap}>
          <div style={headerNum}>
            {num}
            <span style={headerNumNameSep}>|</span>
            <span style={headerName}>{maskedJobs.has(cb.job_id) ? 'Papers to sign' : jobNameWithPlainDates(safeTrim(cb.job_name)) || '—'}</span>
          </div>
          <div style={headerAddr}>{maskedJobs.has(cb.job_id) ? 'Sign them below and the job opens.' : safeTrim(cb.job_address) || '—'}</div>
          {changesLine(cb.job_id)}
          {legLine}
        </div>
      )
    }
    // Clocked on a job NOT on today's schedule.
    if (picked.state === 'on-off-schedule-job' && currentJobInfo) {
      const num = jobNumberLabel(currentJobInfo.service_type_id, currentJobInfo.hcp_number, currentJobInfo.click_number)
      return (
        <div style={headerWrap}>
          <div style={headerNum}>
            {/* A locked job whose row could not be read has no number here: the prompt below says it. */}
            {clockJobHasNoNumber(currentJobInfo) ? null : (
              <>
                {num}
                <span style={headerNumNameSep}>|</span>
              </>
            )}
            <span style={headerName}>{maskedJobs.has(currentJobInfo.id) ? 'Papers to sign' : jobNameWithPlainDates(safeTrim(currentJobInfo.job_name)) || '—'}</span>
          </div>
          <div style={headerAddr}>{maskedJobs.has(currentJobInfo.id) ? 'Sign them below and the job opens.' : safeTrim(currentJobInfo.job_address) || '—'}</div>
          {changesLine(currentJobInfo.id)}
          {legLine}
          <div style={headerStatusLine}>Not on today&rsquo;s schedule</div>
        </div>
      )
    }
    // Clocked in but with no association at all.
    if (picked.state === 'on-off-schedule-job' && openSession && !currentJobInfo) {
      return (
        <div style={headerWrap}>
          <div style={headerName}>Clocked in</div>
          <div style={headerAddr}>No job or bid linked yet</div>
        </div>
      )
    }
    // Clocked on a bid.
    if (picked.state === 'on-bid') {
      if (currentBidInfo) {
        const num = `${(currentBidInfo.bid_number ?? '').trim() || '—'}`
        const proj = safeTrim(currentBidInfo.project_name) || 'Bid'
        return (
          <div style={headerWrap}>
            <div style={headerNum}>{`Bid ${num}`}</div>
            <div style={headerName}>{proj}</div>
            <div style={headerStatusLine}>Clocked into a bid</div>
          </div>
        )
      }
      return (
        <div style={headerWrap}>
          <div style={headerName}>Clocked into a bid</div>
        </div>
      )
    }
    // Not clocked in but has schedule.
    if (picked.state === 'not-clocked-in-with-schedule' && picked.nextBlock) {
      const nb = picked.nextBlock
      const num = jobNumberLabel(nb.service_type_id, nb.hcp_number, nb.click_number)
      return (
        <div style={headerWrap}>
          <div style={headerStatusLine}>Ready to start</div>
          <div style={headerNum}>
            {num}
            <span style={headerNumNameSep}>|</span>
            <span style={headerName}>{maskedJobs.has(nb.job_id) ? 'Papers to sign' : jobNameWithPlainDates(safeTrim(nb.job_name)) || '—'}</span>
          </div>
          <div style={headerAddr}>{maskedJobs.has(nb.job_id) ? 'Sign them below and the job opens.' : safeTrim(nb.job_address) || '—'}</div>
          {changesLine(nb.job_id)}
        </div>
      )
    }
    // No clock, no schedule.
    return (
      <div style={headerWrap}>
        <div style={headerName}>No schedule for today</div>
        <div style={headerStatusLine}>Use Clock In to choose a job manually.</div>
      </div>
    )
  }

  // Decide whether Leave Report has a target job and what that target is. Its number is the job's hcp_number or, on a
  // job numbered in click_number, that (#197): Leave report, Turnaway and % done read it in their headings and titles.
  const leaveReportTarget: LeaveReportJobPick | null = (() => {
    if (picked.currentBlock) {
      const cb = picked.currentBlock
      return {
        id: cb.job_id,
        hcpNumber: effectiveJobLedgerNumber(cb.hcp_number, cb.click_number) || '—',
        jobName: safeTrim(cb.job_name) || '—',
        jobAddress: safeTrim(cb.job_address) || '—',
      }
    }
    if (picked.state === 'on-off-schedule-job' && currentJobInfo) {
      return {
        id: currentJobInfo.id,
        hcpNumber: effectiveJobLedgerNumber(currentJobInfo.hcp_number, currentJobInfo.click_number) || '—',
        jobName: safeTrim(currentJobInfo.job_name) || '—',
        jobAddress: safeTrim(currentJobInfo.job_address) || '—',
      }
    }
    return null
  })()

  /** The job (or bid) the tech leaves on an advance, as the card names it, or null before the first clock-in (v2.5573). */
  const leavingLabel: string | null = (() => {
    if (!openSession) return null
    if (picked.currentBlock) {
      const cb = picked.currentBlock
      return `${jobNumberLabel(cb.service_type_id, cb.hcp_number, cb.click_number)} · ${safeTrim(cb.job_name) || '—'}`
    }
    if (currentJobInfo) return `${jobNumberLabel(currentJobInfo.service_type_id, currentJobInfo.hcp_number, currentJobInfo.click_number)} · ${safeTrim(currentJobInfo.job_name) || '—'}`
    if (currentBidInfo) return `Bid ${(currentBidInfo.bid_number ?? '').trim() || '—'}`
    return 'your open session'
  })()

  // The bids of the day so far (punch list #469): on the office job, or on no job, the header counts them where the
  // job's name was, and a press opens the list. A job whose words are not read yet, or are masked, keeps its header.
  const bidsJobId = openSession?.jobLedgerId ?? null
  const bidsJobLabel = !bidsJobId ? null : picked.currentBlock || currentJobInfo ? leavingLabel : undefined
  const bidsNow = useJobModeBids({
    enabled: authUser?.id === userId && !keptDay && bidsJobLabel !== undefined && !(bidsJobId && maskedJobs.has(bidsJobId)),
    role,
    sessionId: openSession?.id ?? null,
    onBid: !!openSession?.bidId,
    jobId: bidsJobId,
    jobLabel: bidsJobLabel ?? null,
  })
  const [bidsListOpen, setBidsListOpen] = useState(false)
  const rereadBids = bidsNow.reread
  const closeBidsList = useCallback(() => {
    setBidsListOpen(false)
    rereadBids()
  }, [rereadBids])
  const bidsWindow = bidsListOpen ? <JobModeBidsWindow userId={userId} role={role} prefixMap={prefixMap} onClose={closeBidsList} /> : null

  // Job the "Job calendar" link opens: the header's job (current block →
  // off-schedule clock job → next block), matching what the tech is looking at.
  const jobCalendarTarget: JobCalendarJobIdentity | null = (() => {
    const identity = (
      id: string,
      hcp: string | null,
      click: string | null,
      name: string | null,
      addr: string | null,
      stid: string | null,
    ): JobCalendarJobIdentity => ({
      id,
      hcp_number: hcp,
      click_number: click,
      job_name: name,
      job_address: addr,
      serviceType: stid && serviceTypeNames[stid] ? { name: serviceTypeNames[stid]! } : null,
    })
    if (picked.currentBlock) {
      const cb = picked.currentBlock
      return identity(cb.job_id, cb.hcp_number, cb.click_number, cb.job_name, cb.job_address, cb.service_type_id)
    }
    if (picked.state === 'on-off-schedule-job' && currentJobInfo) {
      const cj = currentJobInfo
      return identity(cj.id, cj.hcp_number, cj.click_number, cj.job_name, cj.job_address, cj.service_type_id)
    }
    if (picked.state === 'not-clocked-in-with-schedule' && picked.nextBlock) {
      const nb = picked.nextBlock
      return identity(nb.job_id, nb.hcp_number, nb.click_number, nb.job_name, nb.job_address, nb.service_type_id)
    }
    return null
  })()
  // Materials on site (the owner's pick of 2026-11-20): one press beside Job calendar on the job the card names,
  // with the count of the cages and boxes on that job's site when there are any.
  const siteDoorFacts = useSiteDoorFacts(jobCalendarTarget?.id)
  const siteBoxWords = siteBoxDoorWords(siteDoorFacts?.boxes)
  // What on the site wants a hand (v2.8103): the boxes due a count and the printed stickers waiting. Null when nothing does.
  const siteNews = siteDoorNews(siteDoorFacts)
  // Running low (punch list #503): how many of the job's parts need an order, for On this job now. Read only where
  // the site holds a cage or a box.
  const lowPartCount = useJobRunningLowCount(jobCalendarTarget?.id, (siteDoorFacts?.boxes ?? 0) > 0)
  // The work an unsigned change order holds on this job (punch list #507, PR 3b): our own crew reads what a trade reads.
  const crewHolds = useCrewJobHolds(jobCalendarTarget?.id)
  // The loads that arrive today on this job (punch list #502, PR 3b), and the job whose arrival sheet is open.
  const jobDeliveries = useJobDeliveries(jobCalendarTarget?.id)
  const arrivalViewer = { userId, actorId: authUser?.id, role, readOnly }
  const [arrival, setArrival] = useState<(typeof arrivalViewer & { jobId: string }) | null>(null)
  // Retire the sheet immediately on a context change. Returning to the old view requires a fresh press.
  const arrivalJob = arrival && arrival.jobId === jobCalendarTarget?.id && arrival.userId === userId &&
    arrival.actorId === authUser?.id && arrival.role === role && arrival.readOnly === readOnly ? arrival.jobId : null
  useLayoutEffect(() => {
    if (arrival && !arrivalJob) setArrival(null)
  }, [arrival, arrivalJob])

  // The day's press (the right button): its six states are the kernel's (`pickJobModeDayPress`),
  // read once here for the desktop grid and the phone's press bar alike.
  const rightButton = pickJobModeDayPress({
    leg,
    state: picked.state,
    hasNextBlock: picked.nextBlock != null,
    canClockOut,
  })

  /** On my way (v2.5573): every advance to a scheduled job opens the sheet, on the suggested job or the one tapped. */
  function openAdvanceModal(_intent: 'start-first' | 'next-job', initialJobId: string | null) {
    setOnMyWay({ initialJobId })
  }

  async function handleRightButton() {
    if (rightButton.kind === 'manual-clock-in') {
      // Defer to existing clock-in flow.
      requestOpenUpdateFocus()
      return
    }
    if (rightButton.kind === 'open-update-focus') {
      requestOpenUpdateFocus()
      return
    }
    if (rightButton.kind === 'wrap-up') {
      // Same guarded flow as the visible clock-out button (tally gate + review).
      requestClockOut()
      return
    }
    if (rightButton.kind === 'last-job') {
      // No-op; the button is informational.
      return
    }
    if (rightButton.kind === 'im-here') {
      if (sessionPending) {
        showToast('Your clock in is still waiting to send. I’m here goes once it lands.', 'warning')
        return
      }
      setImHere(true)
      return
    }
    openAdvanceModal(rightButton.intent ?? 'next-job', picked.nextBlock?.job_id ?? null)
  }

  // The job window's Leaving (punch list #189, the Leaving PR): the sheet for the day's next job, through the bridge,
  // while this card is mounted; false with no next job, so the window opens Update Focus as before.
  const nextBlockJobId = picked.nextBlock?.job_id ?? null
  useEffect(() => {
    registerOnMyWayOpener(() => {
      if (!nextBlockJobId) return false
      setOnMyWay({ initialJobId: nextBlockJobId })
      return true
    })
    return () => registerOnMyWayOpener(null)
  }, [registerOnMyWayOpener, nextBlockJobId])

  /** Rail rows a tech can jump to: unvisited, not the current focus. */
  function handleRailRowTap(row: JobModeDayRailRow) {
    // A job that waits on this person's signature leads to its prompt, and no clock moves.
    if (closedJobs.has(row.block.job_id)) {
      setPapersJob(row.block.job_id)
      return
    }
    if (row.status === 'current' || row.status === 'done') return
    openAdvanceModal(openSession ? 'next-job' : 'start-first', row.block.job_id)
  }

  function formatBlockTime(t: string): string {
    const m = /^(\d{1,2}):(\d{2})/.exec(t.trim())
    if (!m?.[1] || !m[2]) return t
    const h = Number(m[1])
    const hh = h % 12 === 0 ? 12 : h % 12
    return `${hh}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
  }

  // Where the advance modal can send the tech: today's still-open jobs.
  const advanceDestinations: OnMyWayDestination[] = dayRail.rows
    .filter((r) => (r.status === 'still-open' || r.status === 'upcoming') && !closedJobs.has(r.block.job_id))
    .map((r) => ({
      jobId: r.block.job_id,
      label: `${jobNumberLabel(r.block.service_type_id, r.block.hcp_number, r.block.click_number)} · ${safeTrim(r.block.job_name) || '—'}`,
      sublabel: `${formatBlockTime(r.block.time_start)} · ${safeTrim(r.block.job_address) || '—'}`,
      suggested: picked.nextBlock?.job_id === r.block.job_id,
      jobName: safeTrim(r.block.job_name) || null,
      jobAddress: safeTrim(r.block.job_address) || null,
      timeEnd: r.block.time_end || null,
    }))

  function leaveReportDisabledReason(): string | null {
    if (!leaveReportTarget) {
      if (picked.state === 'on-bid') return 'Clocked into a bid — no job to report on.'
      if (picked.state === 'not-clocked-in-with-schedule') return 'Start a job first.'
      if (picked.state === 'no-clock-no-schedule') return 'Start a job first.'
      return 'No current job to report on.'
    }
    return null
  }

  const leaveDisabledReason = leaveReportDisabledReason()
  const leaveDisabled = leaveDisabledReason !== null

  /** Write up a change (v2.4057): a quiet link under the action row, on the clocked-in job or the one ready to start. */
  const writeUpChangeDoor = useQuickEstimateDoor(userId, role)
  const [writeUpChangeOpen, setWriteUpChangeOpen] = useState(false)
  /** Counts what Message the customer sent, so Job updates reads the note or the text without a reload. */
  const [jobUpdatesRev, setJobUpdatesRev] = useState(0)
  /** The details section's Message the customer (#125 PR 7) asks the card's door to open: one sheet, one read. */
  const [messageDoorRev, setMessageDoorRev] = useState(0)
  /** Hand the phone to the customer (v2.4159): on the clocked-in job, for the roles that speak for the company on site, until the job is signed. */
  const handPhoneJobId = leaveReportTarget?.id ?? null
  const [handPhone, setHandPhone] = useState<HandPhoneState | null>(null)
  const [handPhoneBusy, setHandPhoneBusy] = useState(false)
  useEffect(() => {
    if (!handPhoneJobId || !canHandThePhone(role)) {
      setHandPhone(null)
      return
    }
    let cancelled = false
    void supabase
      .from('job_contracts')
      .select('status, voided_at')
      .eq('job_id', handPhoneJobId)
      .then(({ data }) => {
        if (!cancelled) setHandPhone(handPhoneState((data ?? []) as Array<{ status: string; voided_at: string | null }>))
      })
    return () => {
      cancelled = true
    }
  }, [handPhoneJobId, role])
  const handPhoneDoor = handPhoneJobId && handPhone ? handPhoneDoorText(handPhone) : null
  const handThePhone = async () => {
    if (!handPhoneJobId || handPhoneBusy) return
    setHandPhoneBusy(true)
    try {
      const res = await openInPersonSigning({ jobId: handPhoneJobId, authUserId: userId ?? null, origin: window.location.origin })
      if (!res.ok) {
        showToast(res.error, 'error')
        return
      }
      goToSigningPage(res.url)
    } finally {
      setHandPhoneBusy(false)
    }
  }
  const writeUpChangeJobId =
    leaveReportTarget?.id ??
    (picked.state === 'not-clocked-in-with-schedule' && picked.nextBlock ? picked.nextBlock.job_id : null)

  /** Clock out (lunch, a parts run, leaving early): the quiet link's rule, shared with the bar's button. */
  const clockOutShown = dayOnScreen && clockOutOffered({ sessionOpen: daySession != null, canClockOut, dayPressKind: rightButton.kind })

  /**
   * Break (punch list #473, step 3): beside the quiet Clock out at a desk and on the phone's bar, through the clock
   * bar's own kernel and presses. The band is drawn once the card reads no open session, so it never sits beside one.
   */
  const breakShown = dayOnScreen && jobModeBreakOffered({ doorOpen: breakDoor.state.offered, sessionOpen: daySession != null, canClockOut, leg })
  const breakInHand = dayOnScreen && daySession == null ? breakDoor.state.inHand : null
  const breakSending = breakDoor.state.sending != null
  /** The job or bid in words for Back to work, where the card can name it. */
  const breakAbout = picked.currentBlock || currentJobInfo || currentBidInfo ? (leavingLabel ?? undefined) : undefined
  const takeBreak = () => {
    breakDoor.requestBreak(breakAbout)
  }
  const onBreakBand = breakInHand ? (
    <JobModeOnBreak
      brk={breakInHand}
      phone={phone}
      held={held}
      sending={breakDoor.state.sending}
      onBack={() => {
        breakDoor.requestBackToWork()
      }}
      onDone={() => {
        breakDoor.requestEndBreak()
      }}
    />
  ) : null

  /** % done (punch list #189, PR 2): the My Schedule stepper, opened from the bar on the clocked-in job. */
  const [pctJob, setPctJob] = useState<{ id: string; hcpNumber: string; jobName: string; label: string } | null>(null)

  /** The phone's press bar: the kernel's rows, and one handler that runs the card's own flows. */
  const pressBar = phone
    ? buildJobModePressBar({
        dayPress: rightButton,
        role,
        sessionOpen: daySession != null,
        canClockOut,
        hasCurrentJob: leaveReportTarget != null,
        breakOffered: breakShown,
        onBreak: breakInHand != null,
        breakSending,
      })
    : null
  function handlePressBar(id: PressBarButtonId) {
    if (id === 'day-press') {
      void handleRightButton()
      return
    }
    if (id === 'clock-out') {
      requestClockOut()
      return
    }
    if (id === 'break') {
      takeBreak()
      return
    }
    if (id === 'back-to-work') {
      breakDoor.requestBackToWork()
      return
    }
    if (!leaveReportTarget) return
    if (id === 'leave-report') onLeaveReport(leaveReportTarget)
    else if (id === 'turnaway') onTurnaway(leaveReportTarget)
    else if (id === 'pct-done') {
      setPctJob({
        id: leaveReportTarget.id,
        hcpNumber: leaveReportTarget.hcpNumber,
        jobName: leaveReportTarget.jobName,
        label: leavingLabel ?? leaveReportTarget.jobName,
      })
    }
  }

  const quietLink: CSSProperties = phone ? { ...quietClockOutBtn, ...quietLinkPhone } : quietClockOutBtn
  // Details for the clocked-in job, else the Ready-to-start next job.
  const detailsTarget =
    leaveReportTarget ??
    (picked.state === 'not-clocked-in-with-schedule' && picked.nextBlock
      ? {
          id: picked.nextBlock.job_id,
          jobAddress: safeTrim(picked.nextBlock.job_address),
        }
      : null)
  // The job the short page's Open this job row opens: the details' job, unless its papers still close it.
  const shortDetailsTarget = detailsTarget && !closedJobs.has(detailsTarget.id) ? detailsTarget : null
  const openMaterialsOnSite = () => navigate(siteBoxDoorHref(jobCalendarTarget?.id ?? leaveReportTarget?.id))
  const siteBoxCountPill = siteBoxWords.count ? (
    <span style={jobDoorCount} data-testid="job-mode-materials-count">
      {siteBoxWords.count}
    </span>
  ) : null
  // The short page's copy, inside Open this job: a quiet link among the job's details.
  const materialsOnSiteLink = (
    <button
      type="button"
      style={{ ...quietLink, color: 'var(--text-link)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
      aria-label={siteBoxWords.aria}
      title={siteBoxWords.title}
      onClick={openMaterialsOnSite}
      data-testid="job-mode-materials-on-site"
    >
      <span aria-hidden>▦</span>
      {siteBoxWords.label}
      {siteBoxCountPill}
    </button>
  )
  const jobDoor = phone ? jobDoorPressPhone : jobDoorPress

  /**
   * Today's stops. `roomy` is the new phone layout's card (`lib/phoneLayout/jobCard.ts`): the same rows and the same
   * presses at a thumb's size, and a day that holds one stop is one line, the time and where it stands in the day.
   * The job's name is in the card's title then, so the line does not say it again.
   */
  function renderRail(roomy: boolean) {
    if (!dayOnScreen || dayRail.rows.length === 0) return null
    const oneLine = roomy && oneStopToday(dayRail.rows.length)
    return (
      <div style={railWrap} data-job-mode-rail={oneLine ? 'one' : undefined}>
        {oneLine ? null : (
          <div style={roomy ? railTitleRoomy : railTitle}>
            Today · {dayRail.doneCount} of {dayRail.totalCount} done
          </div>
        )}
        {dayRail.rows.map((row) => {
          const closedRow = closedJobs.has(row.block.job_id)
          const locked = maskedJobs.has(row.block.job_id)
          const tappable = closedRow || row.status === 'still-open' || row.status === 'upcoming'
          const dot =
            row.status === 'done' ? (
              <span style={{ ...railDotBase, background: '#15803d', color: 'white' }} aria-hidden="true">✓</span>
            ) : row.status === 'current' ? (
              <span style={{ ...railDotBase, border: '5px solid #16a34a', background: 'var(--surface)' }} aria-hidden="true" />
            ) : row.status === 'still-open' ? (
              <span style={{ ...railDotBase, border: '2px solid #d97706', color: '#d97706' }} aria-hidden="true">!</span>
            ) : (
              <span style={{ ...railDotBase, border: '2px solid var(--text-faint)' }} aria-hidden="true" />
            )
          const num = jobNumberLabel(row.block.service_type_id, row.block.hcp_number, row.block.click_number)
          const name = safeTrim(row.block.job_name) || '—'
          // The row's words: a date typed into the name reads as the day and the month and day. `name` stays for what a window saves.
          const shownName = jobNameWithPlainDates(name)
          return (
            <Fragment key={row.block.job_id}>
            <button
              type="button"
              disabled={!tappable || held}
              className={held && tappable ? 'keptPress' : undefined}
              title={held && tappable ? READING_AGAIN_WORDS : undefined}
              aria-label={
                locked
                  ? `Sign the papers for ${num}`
                  : tappable
                  ? `Go to ${num} ${shownName}`
                  : `${num} ${shownName} — ${row.status === 'current' ? 'current job' : 'done'}`
              }
              style={{
                ...(roomy ? railRowRoomy : railRowBase),
                cursor: tappable ? 'pointer' : 'default',
                ...(row.status === 'current'
                  ? { background: 'var(--bg-green-tint)', outline: '1.5px solid #16a34a' }
                  : null),
                ...(row.status === 'done' ? { color: 'var(--text-muted)' } : null),
              }}
              onClick={() => handleRailRowTap(row)}
            >
              {dot}
              {oneLine ? null : <span style={railTimeStyle}>{formatBlockTime(row.block.time_start)}</span>}
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {locked ? <LockedJobLine jobId={row.block.job_id} /> : oneLine ? oneStopLineWords(formatBlockTime(row.block.time_start)) : `${num} · ${shownName}`}
              </span>
              {row.status === 'current' ? (
                <span style={{ ...(roomy ? railFlagRoomy : railFlagStyle), color: '#16a34a' }}>NOW</span>
              ) : row.status === 'still-open' ? (
                <span style={{ ...(roomy ? railFlagRoomy : railFlagStyle), color: '#d97706' }}>STILL OPEN</span>
              ) : null}
            </button>
            {/* Equipment pre-use check (punch list #270, SPIKE): the machine stops under the job's row */}
            {locked ? null : <RailMachineStops jobId={row.block.job_id} jobWords={`${num} · ${name}`} day={workDateYmd} userId={authUser?.id ?? null} byName={profileName} />}
            </Fragment>
          )
        })}
      </div>
    )
  }

  // The card's pieces that both layouts draw: each is written once here and placed by the layout.
  const calendarWindow = jobCalendarOpen && jobCalendarTarget ? (
    <JobCalendarModal
      job={jobCalendarTarget}
      onClose={() => setJobCalendarOpen(false)}
      canOpenJobScheduleModal={false}
      canOpenWeekDispatch={canOpenWeekDispatch}
      onOpenSchedule={() => {}}
      onOpenWeekDispatch={(selectedYmd) => {
        const week = (selectedYmd ? companyWeekStartSundayContaining(selectedYmd) : null) ?? getDefaultWeekRange().start
        setJobCalendarOpen(false)
        navigate(scheduleDispatchWeekUrl(jobCalendarTarget.id, week))
      }}
    />
  ) : null
  // The trip (punch list #379, PR 7b). Clocked in on a job, with the session landed: the question and the banner, after the clock in.
  // Ready to start a job: the banner alone (no session, so nothing is asked). No job, no trip.
  const tripBlock = held || sessionPending ? null : openSession?.jobLedgerId && leaveReportTarget?.id === openSession.jobLedgerId ? (
    <JobModeTrip key={openSession.jobLedgerId} jobId={openSession.jobLedgerId} sessionId={openSession.id} travel={loading ? undefined : travelFacts} jobLabel={leavingLabel ?? leaveReportTarget.jobName} jobAddress={leaveReportTarget.jobAddress === '—' ? null : leaveReportTarget.jobAddress} />
  ) : !openSession && picked.state === 'not-clocked-in-with-schedule' && picked.nextBlock ? (
    <JobModeTrip key={picked.nextBlock.job_id} jobId={picked.nextBlock.job_id} sessionId={null} travel={null} jobLabel={safeTrim(picked.nextBlock.job_name) || '—'} jobAddress={safeTrim(picked.nextBlock.job_address) || null} />
  ) : null
  const errorPanel = error && !held ? (
    // A read is safe to repeat: when the signal returns the card reads the day again by itself.
    <OfflineRetryPanel failure={error} onRetry={reload} surface="job-mode-card" idempotent busy={loading} style={{ justifyContent: 'center' }} messageStyle={errorRow} />
  ) : null
  const myStatementLink = myStatement.url ? (
    <div style={{ margin: '0 0 0.5rem', textAlign: 'center' }}>
      <a
        href={myStatement.url}
        target="_blank"
        rel="noopener"
        aria-label="My statement — opens your work and pay portal"
        style={{ display: 'inline-block', padding: '0.4rem 0.9rem', borderRadius: 999, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontWeight: 600, fontSize: '0.9rem', textDecoration: 'none' }}
      >
        My statement ↗
      </a>
    </div>
  ) : null
  const changeOrderLink = dayOnScreen && writeUpChangeDoor && writeUpChangeJobId ? (
    <button
      type="button"
      style={{ ...quietLink, color: 'var(--text-link)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
      aria-label="Make change order"
      title={held ? READING_AGAIN_WORDS : 'Make change order on this job — extra work the customer asked for'}
      disabled={held}
      className={held ? 'keptPress' : undefined}
      onClick={() => setWriteUpChangeOpen(true)}
    >
      <WriteUpChangeGlyph size={16} />
      Make change order
    </button>
  ) : null
  const handPhoneLink = dayOnScreen && handPhoneDoor ? (
    <button
      type="button"
      style={{ ...quietLink, color: 'var(--text-link)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
      aria-label="Hand the phone to the customer to sign"
      title={held ? READING_AGAIN_WORDS : handPhoneDoor.title}
      disabled={handPhoneBusy || held}
      className={held ? 'keptPress' : undefined}
      onClick={() => void handThePhone()}
      data-testid="job-mode-hand-phone"
    >
      <span aria-hidden>✍</span>
      {handPhoneBusy ? 'Opening the agreement…' : handPhoneDoor.label}
    </button>
  ) : null
  const writeUpWizard = writeUpChangeOpen && writeUpChangeJobId ? (
    <QuickEstimateWizard open initialJobId={writeUpChangeJobId} onClose={() => setWriteUpChangeOpen(false)} />
  ) : null
  const pctWindow = pctJob ? (
    <FieldPctUpdateModal
      job={pctJob}
      onClose={() => setPctJob(null)}
      onSaved={() => setJobUpdatesRev((n) => n + 1)}
    />
  ) : null
  const papersWindow = papersJob ? (
    <JobPapersGateModal
      jobId={papersJob}
      role={role}
      onClose={() => setPapersJob(null)}
      onOpenJob={() => {
        void rereadJobsClosedToMe().then(() => setPapersJob(null))
      }}
    />
  ) : null
  const onMyWaySheet = onMyWay ? (
    <OnMyWaySheet
      userId={userId}
      me={profileName}
      role={role}
      destinations={advanceDestinations}
      initialJobId={onMyWay.initialJobId ?? picked.nextBlock?.job_id ?? null}
      leaving={leavingLabel}
      canFinishDay={Boolean(openSession && canClockOut)}
      apply={applyUpdateFocusDirect}
      onFinishDay={() => {
        setOnMyWay(null)
        requestClockOut()
      }}
      io={onMyWayIo}
      onDone={() => setJobUpdatesRev((n) => n + 1)}
      onClose={() => setOnMyWay(null)}
    />
  ) : null
  const imHereSheet = imHere && openSession && leaveReportTarget ? (
    <ImHereSheet
      sessionId={openSession.id}
      jobId={leaveReportTarget.id}
      jobLabel={leavingLabel ?? leaveReportTarget.jobName}
      jobName={leaveReportTarget.jobName === '—' ? null : leaveReportTarget.jobName}
      jobAddress={leaveReportTarget.jobAddress === '—' ? null : leaveReportTarget.jobAddress}
      userId={userId}
      me={profileName}
      role={role}
      travelFacts={travelFacts}
      io={onMyWayIo}
      onDone={() => {
        setJobUpdatesRev((n) => n + 1)
        void reload()
      }}
      onClose={() => setImHere(false)}
    />
  ) : null
  const arrivalSheet = arrivalJob ? (
    <DeliveryArrivalSheet jobId={arrivalJob} loads={loadsOn(arrivalJob)} userId={authUser?.id ?? null} byName={profileName ?? authUser?.email?.split('@')[0] ?? 'someone'} onChanged={jobDeliveries.reload} onClose={() => setArrival(null)} />
  ) : null
  const pressBarEl = pressBar ? (
    <JobModePressBar rows={pressBar} dayPressTone={rightButton.tone} noJobReason={leaveDisabledReason} onPress={handlePressBar} held={held} oneRow={newPhoneLayout.on} />
  ) : null

  // ── The new phone layout (`lib/phoneLayout/jobCard.ts`) ──
  // The same day, the same job, the same presses and sheets: only where each piece is drawn changes. Off, at a
  // desk, on the short page, with no job or with a job its papers close, the card below is the card it was.
  const phoneCard = phoneJobCardOn({ on: newPhoneLayout.on, short, dayOnScreen, hasJob: detailsTarget != null, closedByPapers: detailsTarget != null && closedJobs.has(detailsTarget.id) })
  // The squares above the card fold into it for this job, and for no other (`foldedJob.ts`).
  const phoneCardJobId = phoneCard && detailsTarget ? detailsTarget.id : null
  useEffect(() => {
    setFoldedJobId(phoneCardJobId)
  }, [phoneCardJobId])
  useEffect(() => () => setFoldedJobId(null), [])

  if (phoneCard && detailsTarget) {
    const address = detailsTarget.jobAddress === '—' ? '' : detailsTarget.jobAddress
    const directionsUrl = directionsUrlForAddress(address)
    // Text is offered exactly where Message the customer is today: on the job the person is clocked onto, to the roles the door is for.
    const textDoor =
      !loading && leaveReportTarget && leaveReportTarget.id === detailsTarget.id && jobModeMessagesOffered(role) ? (
        <MessageCustomerDoor
          jobId={leaveReportTarget.id}
          jobName={leaveReportTarget.jobName === '—' ? null : leaveReportTarget.jobName}
          jobAddress={leaveReportTarget.jobAddress === '—' ? null : leaveReportTarget.jobAddress}
          userId={userId}
          me={profileName}
          style={CARD_PRESS}
          words={JOB_CARD_FIRST_ROW_WORDS.text}
          onDone={() => setJobUpdatesRev((n) => n + 1)}
        />
      ) : null
    // The superintendent's line (punch list #242, PR 4), as on the card below.
    const paceCard = role === 'superintendent' ? <SuperintendentCard key={`line-${detailsTarget.id}`} jobId={detailsTarget.id} rev={jobUpdatesRev} onSetPct={setPctJob} short={short} onAsked={() => setJobUpdatesRev((n) => n + 1)} /> : null
    // What on the site wants a hand, under the row's name: the same two facts the line under the old press said.
    const materialsNote = siteNews ? (
      <span aria-label={`Materials on site: ${siteNews.plain}`} data-testid="job-mode-materials-news">
        {siteNews.due ? (
          <span style={jobDoorNewsDue} data-testid="job-mode-materials-due">
            <ValueSentence text={siteNews.due} />
          </span>
        ) : null}
        {siteNews.due && siteNews.stickers ? <span aria-hidden> · </span> : null}
        {siteNews.stickers ? (
          <span data-testid="job-mode-materials-stickers">
            <ValueSentence text={siteNews.stickers} />
          </span>
        ) : null}
      </span>
    ) : null
    return (
      <div style={cardWrap} className="jobModeCardPhone" data-phone-card="" data-kept-read={held ? '' : undefined} data-testid="job-mode-card">
        {held ? (
          <KeptReadStamp className="keptReadStampTight" lead={PHONE_DAY_KEPT_LEAD} readAt={kept.readAt ?? 0} failed={kept.failed} onRetry={() => void reload()} />
        ) : null}
        {loading && !held ? <div style={{ ...headerStatusLine, textAlign: 'center' }}>Loading Job Mode…</div> : null}
        {renderHeader()}
        {onBreakBand}
        {bidsWindow}
        {calendarWindow}
        <JobModeDetailsSection
          key={detailsTarget.id}
          jobId={detailsTarget.id}
          jobAddress={address}
          hcpNumber={'hcpNumber' in detailsTarget ? detailsTarget.hcpNumber : undefined}
          jobName={'jobName' in detailsTarget ? detailsTarget.jobName : undefined}
          updatesRev={jobUpdatesRev}
          phone={{
            onDirections: directionsUrl
              ? () => {
                  recordCardPress(userId, role, 'directions')
                  openInExternalBrowser(directionsUrl)
                }
              : null,
            textPress: textDoor,
            day: (
              <>
                {tripBlock}
                {errorPanel}
                {renderRail(true)}
                {paceCard}
              </>
            ),
            materialsRow: (
              <CardRow
                row="materials"
                title={JOB_CARD_ROW_WORDS.materials}
                count={siteBoxWords.count ? <span data-testid="job-mode-materials-count">{siteBoxWords.count}</span> : null}
                note={materialsNote}
                onPress={openMaterialsOnSite}
                ariaLabel={siteBoxWords.aria}
                tip={siteBoxWords.title}
                testId="job-mode-materials-on-site"
              />
            ),
            calendarRow: jobCalendarTarget ? (
              <CardRow row="calendar" title={JOB_CARD_ROW_WORDS.calendar} onPress={() => setJobCalendarOpen(true)} ariaLabel="Open the job calendar" tip="See what days this job is on people's calendars" />
            ) : null,
            pressRowEnd: <MySpendPress userId={userId} role={role} />,
            links: (
              <>
                {changeOrderLink}
                {handPhoneLink}
                {myStatementLink}
              </>
            ),
            onJobDetailsPressed: () => recordCardPress(userId, role, 'job-details'),
          }}
        />
        {writeUpWizard}
        {pctWindow}
        {papersWindow}
        {onMyWaySheet}
        {imHereSheet}
        {arrivalSheet}
        {pressBarEl}
      </div>
    )
  }

  return (
    <div style={cardWrap} data-kept-read={held ? '' : undefined} data-testid="job-mode-card">
      {held ? (
        <KeptReadStamp className="keptReadStampTight" lead={PHONE_DAY_KEPT_LEAD} readAt={kept.readAt ?? 0} failed={kept.failed} onRetry={() => void reload()} />
      ) : null}
      {loading && !held ? (
        <div style={{ ...headerStatusLine, textAlign: 'center' }}>Loading Job Mode…</div>
      ) : null}
      {dayOnScreen ? renderHeader() : null}
      {onBreakBand}
      {bidsWindow}
      {dayOnScreen && jobCalendarTarget ? (
        <div style={jobDoorsRow} data-testid="job-mode-job-doors">
          <button type="button" onClick={() => setJobCalendarOpen(true)} aria-label="Open the job calendar" title="See what days this job is on people's calendars" style={jobDoor}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={13} height={13} fill="currentColor" aria-hidden="true">
              <path d="M224 64C206.3 64 192 78.3 192 96L192 128L160 128C124.7 128 96 156.7 96 192L96 240L544 240L544 192C544 156.7 515.3 128 480 128L448 128L448 96C448 78.3 433.7 64 416 64C398.3 64 384 78.3 384 96L384 128L256 128L256 96C256 78.3 241.7 64 224 64zM96 288L96 480C96 515.3 124.7 544 160 544L480 544C515.3 544 544 515.3 544 480L544 288L96 288z" />
            </svg>
            Job calendar
          </button>
          {/* On the short page the press sits inside Open this job while the card has a job to open. */}
          {short && shortDetailsTarget ? null : (
            <button type="button" onClick={openMaterialsOnSite} aria-label={siteBoxWords.aria} title={siteBoxWords.title} style={jobDoor} data-testid="job-mode-materials-on-site">
              <span aria-hidden>▦</span>
              {siteBoxWords.label}
              {siteBoxCountPill}
            </button>
          )}
        </div>
      ) : null}
      {/* One line under the press, only where the site has news (v2.8103): boxes due a count, stickers waiting for a box. */}
      {dayOnScreen && jobCalendarTarget && siteNews && !(short && shortDetailsTarget) ? (
        <div style={jobDoorNews} aria-label={`Materials on site: ${siteNews.plain}`} data-testid="job-mode-materials-news">
          {siteNews.due ? (
            <span style={jobDoorNewsDue} data-testid="job-mode-materials-due">
              <ValueSentence text={siteNews.due} />
            </span>
          ) : null}
          {siteNews.due && siteNews.stickers ? <span aria-hidden> · </span> : null}
          {siteNews.stickers ? (
            <span data-testid="job-mode-materials-stickers">
              <ValueSentence text={siteNews.stickers} />
            </span>
          ) : null}
        </div>
      ) : null}
      {calendarWindow}
      {tripBlock}
      {errorPanel}
      {renderRail(false)}
      {myStatementLink}
      {/* On a phone these three presses live on the press bar at the foot of the screen (punch list #189, PR 2). */}
      {phone ? null : (
        <div style={buttonRow}>
          <button
            type="button"
            style={leaveDisabled ? { ...leaveReportBtn, ...disabledBtnOverlay } : leaveReportBtn}
            disabled={leaveDisabled || held}
            className={held ? 'keptPress' : undefined}
            title={held ? READING_AGAIN_WORDS : (leaveDisabledReason ?? undefined)}
            aria-label="Leave Report"
            onClick={() => {
              if (!leaveReportTarget) return
              onLeaveReport(leaveReportTarget)
            }}
          >
            {JOB_MODE_PRESS_WORDS.leaveReport}
          </button>
          <button
            type="button"
            style={
              rightButton.kind === 'last-job'
                ? { ...nextJobBtn, ...disabledBtnOverlay }
                : rightButton.kind === 'wrap-up'
                  ? wrapUpBtn
                  : rightButton.kind === 'manual-clock-in'
                    ? manualClockInBtn
                    : rightButton.kind === 'im-here'
                      ? imHereBtn
                      : nextJobBtn
            }
            disabled={rightButton.disabled || held}
            className={held ? 'keptPress' : undefined}
            title={held ? READING_AGAIN_WORDS : undefined}
            aria-label={rightButton.label.replace('\n', ' ')}
            onClick={() => void handleRightButton()}
          >
            {rightButton.label}
          </button>
          {/* Turnaway is offered once the person is on the clock with a job, as on the phone's bar (`turnawayOffered`). */}
          {turnawayOffered({ sessionOpen: daySession != null, hasCurrentJob: leaveReportTarget != null }) ? (
            <button
              type="button"
              style={leaveDisabled ? { ...turnawayBtn, ...disabledBtnOverlay } : turnawayBtn}
              disabled={leaveDisabled || held}
              className={held ? 'keptPress' : undefined}
              title={held ? READING_AGAIN_WORDS : (leaveDisabledReason ?? undefined)}
              aria-label="Turnaway — client not home or site not ready"
              onClick={() => {
                if (!leaveReportTarget) return
                onTurnaway(leaveReportTarget)
              }}
            >
              {JOB_MODE_PRESS_WORDS.turnaway}
            </button>
          ) : null}
        </div>
      )}
      {changeOrderLink}
      {handPhoneLink}
      {!loading && leaveReportTarget && jobModeMessagesOffered(role) ? (
        <MessageCustomerDoor
          jobId={leaveReportTarget.id}
          jobName={leaveReportTarget.jobName === '—' ? null : leaveReportTarget.jobName}
          jobAddress={leaveReportTarget.jobAddress === '—' ? null : leaveReportTarget.jobAddress}
          userId={userId}
          me={profileName}
          style={{ ...quietLink, color: 'var(--text-link)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
          onDone={() => setJobUpdatesRev((n) => n + 1)}
          openRev={messageDoorRev}
        />
      ) : null}
      {writeUpWizard}
      {(breakShown || clockOutShown) && !phone ? (
        <div style={quietClockRow}>
          {/* Break (punch list #473, step 3) sits beside the quiet Clock out, and stays when Wrap Up Day has taken its place. */}
          {breakShown ? (
            <button
              type="button"
              style={quietClockOutBtn}
              data-testid="job-mode-break"
              title={held ? READING_AGAIN_WORDS : BREAK_TITLE}
              disabled={held || breakSending}
              className={held ? 'keptPress' : undefined}
              onClick={takeBreak}
            >
              {BREAK_LABEL}
            </button>
          ) : null}
          {clockOutShown ? (
            <button
              type="button"
              style={quietClockOutBtn}
              aria-label="Clock out"
              title={held ? READING_AGAIN_WORDS : 'Clock out without switching jobs (lunch, leaving early)'}
              disabled={held}
              className={held ? 'keptPress' : undefined}
              onClick={() => requestClockOut()}
            >
              {JOB_MODE_PRESS_WORDS.clockOut}
            </button>
          ) : null}
        </div>
      ) : null}
      {pctWindow}
      {(() => {
        if (detailsTarget && closedJobs.has(detailsTarget.id)) {
          return (
            <div style={{ margin: '0.5rem 0' }}>
              <JobPapersGate key={`papers-${detailsTarget.id}`} jobId={detailsTarget.id} onOpenJob={() => void rereadJobsClosedToMe()} frame />
            </div>
          )
        }
        if (!detailsTarget) {
          // No job of its own, clocked in with no job linked or onto a bid: Job pace still draws, for the next stop.
          const nb = picked.nextBlock
          const nextStopId = paceNextStopJobId({ role, hasOwnJob: false, onAJob: daySession?.jobLedgerId != null, nextJobId: nb?.job_id, closed: nb ? closedJobs.has(nb.job_id) || maskedJobs.has(nb.job_id) : false })
          if (!nb || !nextStopId) return null
          const stop = `${jobNumberLabel(nb.service_type_id, nb.hcp_number, nb.click_number)} · ${jobNameWithPlainDates(safeTrim(nb.job_name)) || '—'}`
          return <SuperintendentCard key={`line-next-${nextStopId}`} jobId={nextStopId} rev={jobUpdatesRev} onSetPct={setPctJob} short={short} onAsked={() => setJobUpdatesRev((n) => n + 1)} nextStop={stop} />
        }
        // The superintendent's line (punch list #242, PR 4): his project's pace from the same kernel as the office's Projects board.
        const paceCard = role === 'superintendent' ? <SuperintendentCard key={`line-${detailsTarget.id}`} jobId={detailsTarget.id} rev={jobUpdatesRev} onSetPct={setPctJob} short={short} onAsked={() => setJobUpdatesRev((n) => n + 1)} /> : null
        const details = (
          <JobModeDetailsSection
            key={detailsTarget.id}
            jobId={detailsTarget.id}
            jobAddress={detailsTarget.jobAddress === '—' ? '' : detailsTarget.jobAddress}
            hcpNumber={'hcpNumber' in detailsTarget ? detailsTarget.hcpNumber : undefined}
            jobName={'jobName' in detailsTarget ? detailsTarget.jobName : undefined}
            updatesRev={jobUpdatesRev}
            onMessageCustomer={!loading && leaveReportTarget && leaveReportTarget.id === detailsTarget.id && jobModeMessagesOffered(role) ? () => setMessageDoorRev((n) => n + 1) : undefined}
            arrivalAbove={short}
          />
        )
        if (!short) {
          return (
            <>
              {paceCard}
              {details}
            </>
          )
        }
        // The short page (punch list #384): the lower half behind one row, a fold in place, then the pace line.
        // Is it as told? stays over the fold (punch list #382): it is asked on arrival, and it draws nothing on a day
        // with nothing to ask, so the page is still one screen. The details are told not to draw a second one.
        const open = shortJobOpen === detailsTarget.id
        const w = JOB_MODE_SHORT_WORDS.openJob
        return (
          <>
            <JobModeArrivalCheck key={`arrival-${detailsTarget.id}`} jobId={detailsTarget.id} />
            <JobHandoff job={detailsTarget.id} label={detailsTarget.jobAddress} onChange={() => setJobUpdatesRev(n => n + 1)} />
            <JobModeShortRow testId="job-mode-short-open-job" title={open ? w.openTitle : w.title} note={open ? w.openNote : w.note} expanded={open} onPress={() => setShortJobOpen(open ? null : detailsTarget.id)} />
            {open ? (
              <div data-testid="job-mode-short-job" style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
                {dayOnScreen ? materialsOnSiteLink : null}
                {details}
              </div>
            ) : null}
            {paceCard}
          </>
        )
      })()}
      {papersWindow}
      {onMyWaySheet}
      {imHereSheet}
      {arrivalSheet}
      {pressBarEl}
    </div>
  )
}
