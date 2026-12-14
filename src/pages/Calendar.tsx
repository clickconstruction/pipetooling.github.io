import { useEffect, useMemo, useRef, useState } from 'react'
import { useJobsLockedInLists } from '../hooks/useJobsClosedToMe'
import { LOCKED_ROW_NAME } from '../lib/jobs/jobPapers'
import { LockedJobText } from '../components/jobs/JobPapersGate'
import { Link } from 'react-router-dom'
import './Calendar.css'
import { supabase } from '../lib/supabase'
import { fetchTwinUserIds } from '../lib/fetchTwinUserIds'
import { partitionBidsByScope } from '../lib/bidBoardScope'
import { bidFollowupCalendarItems, type BidFollowupCalendarItem } from '../lib/bids/bidFollowupsDue'
import { loadBidFollowupRows } from '../hooks/useBidFollowupsDue'
import { useAuth } from '../hooks/useAuth'
import { useMatchMedia } from '../hooks/useMatchMedia'
import { useEscapeKey } from '../hooks/useEscapeKey'
import type { Database } from '../types/database'
import { withSupabaseRetry } from '../utils/errorHandling'
import { APP_CALENDAR_TZ } from '../utils/dateUtils'
import { isAssistantLike, isSubcontractorLikeRole } from '../lib/subcontractorLikeRole'
import { PersonalTimeOffModal } from '../components/PersonalTimeOffModal'
import { aggregateCalendarClockedHoursByDate } from '../lib/calendarClockedHoursByDate'
import { CLOCK_SESSION_CALENDAR_SELECT } from '../lib/clockSessionSelect'
import {
  calendarRawToClockSessionRow,
  calendarSessionChipLabel,
  calendarSessionChipTooltip,
  CALENDAR_SESSION_CHIP_CAP,
  formatCalendarSessionDurationCompact,
  formatSessionRangeCentral,
  groupActiveClockSessionsByWorkDate,
  isCalendarClockSessionActive,
  type CalendarClockSessionRaw,
} from '../lib/calendarClockSessionDisplay'
import { resolveCalendarWorkday, timeOffKindLabel } from '../lib/resolveCalendarWorkday'
import { defaultAvailabilityIo } from '../lib/people/availabilityIo'
import type { AvailableHoursAnswer } from '../lib/people/utilization'
import { workingDayForClock } from '../lib/people/workingHours'
import { formatDateKey, getDaysInMonth, getVisibleGridDateRange, monthAnchorForMyDay } from '../lib/calendarMonthGrid'
import type { ClockSessionRow } from '../types/clockSessions'
import { PreviewJobModal } from '../components/calendar/PreviewJobModal'
import { scheduleFormatTimeHm, scheduleFormatWindow } from '../lib/jobScheduleChicago'
import { CAN_VIEW_SCHEDULE_DISPATCH_ROLES } from '../lib/scheduleDispatchEditRoles'
import { EmptyState } from '../components/EmptyState'
import { CALENDAR_UPCOMING_EMPTY, calendarMyDayEmptyWords } from '../lib/calendarEmptyWords'
import { monthNameMinWidth, upcomingRowLayout } from '../lib/calendarPhoneLayout'
import { monthCellLines, monthCellWordsJoined, type MonthCellCounts } from '../lib/calendarMonthCellWords'
import { CalendarPhoneCellLines, CalendarPhoneDayHint, CalendarPhoneDayList, type CalendarPhoneDayRow } from '../components/calendar/CalendarPhoneDay'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { useJobDetailModal } from '../contexts/JobDetailModalContext'

type UserRole = 'dev' | 'master_technician' | 'assistant' | 'subcontractor' | 'helpers' | 'estimator'

const CALENDAR_PLAN_CHIP_CAP = 3

/** Move “Show my workday” and “Show recorded time” below the month grid on narrow viewports. */
const CALENDAR_MOBILE_CHROME_MQ = '(max-width: 640px)'

type PlannedBlockRow = {
  id: string
  job_id: string
  work_date: string
  time_start: string
  time_end: string
  note: string | null
  jobs_ledger: { hcp_number: string; job_name: string } | null
}

type CalendarStep = {
  id: string
  name: string
  project_id: string
  project_name: string
  scheduled_start_date: string | null
  started_at: string | null
  status: string
}

type CalendarBid = {
  id: string
  project_name: string
  bid_due_date: string
  bid_date_sent: string | null
  service_type_name: string
}

type CalendarProspectCallback = {
  id: string
  prospect_id: string
  callback_date: string
  title: string | null
}

type SalaryTemplateRow = Database['public']['Tables']['salary_work_schedule_templates']['Row']
type SalaryOverrideRow = Database['public']['Tables']['salary_work_schedule_day_overrides']['Row']
type UserTimeOffRow = Database['public']['Tables']['user_time_off']['Row']

type NcnsCalendarDayInfo = {
  id: string
  created_at: string
  details: string | null
}

type UpcomingListItem =
  | { dateKey: string; type: 'step'; step: CalendarStep }
  | { dateKey: string; type: 'bid'; bid: CalendarBid }
  | { dateKey: string; type: 'callback'; callback: CalendarProspectCallback }
  | { dateKey: string; type: 'bid_followup'; followup: BidFollowupCalendarItem }
  | { dateKey: string; type: 'time_off'; timeOff: UserTimeOffRow }
  | { dateKey: string; type: 'salary_override'; workDate: string }

function getBidSubmissionStatus(bid: CalendarBid): 'on time' | 'early' | 'not sent' {
  if (!bid.bid_date_sent || !bid.bid_date_sent.trim()) return 'not sent'
  const dueDate = bid.bid_due_date.slice(0, 10)
  const sentDate = bid.bid_date_sent.slice(0, 10)
  if (sentDate < dueDate) return 'early'
  return 'on time'
}

function getBidSubmissionStatusColor(status: 'on time' | 'early' | 'not sent'): string {
  return status === 'not sent' ? 'var(--text-red-600)' : '#16a34a'
}

const CALENDAR_DAY_ACCENT = '#2563eb'
const CALENDAR_DAY_HOVER_BG = '#eff6ff'
/** In-month date numeral: #1d4ed8 on light, a light blue on the dark card (v2.5981; the fixed hex read 2.19:1 there). */
const CALENDAR_DAY_NUMERAL = 'var(--text-blue-700)'
/** The neighbouring months' dates: grey, but 4.5:1 on white (v2.5981; #9ca3af read 2.54:1). */
const CALENDAR_DAY_NUMERAL_OTHER_MONTH = 'var(--text-muted)'

function calendarGridDayAriaLabel(day: Date, phoneWords?: string): string {
  const when = day.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  // On a phone a tap lists the day under the grid, and the cell's name says what the cell says (punch list #487).
  if (phoneWords !== undefined) return `${when}${phoneWords ? `, ${phoneWords}` : ''}, list this day`
  return `${when}, open day details`
}

// Helper functions for Central Time (America/Chicago timezone)

/**
 * Mobile-friendly time window. `scheduleFormatWindow` returns `8:00 AM–12:00 PM`;
 * this drops the `:00` minutes when zero and adds spaces around the en-dash so the
 * narrow planned-work chip reads `8 AM – 12 PM`.
 */
function compactScheduleWindow(timeStart: string, timeEnd: string): string {
  const start = scheduleFormatTimeHm(timeStart).replace(':00 ', ' ')
  const end = scheduleFormatTimeHm(timeEnd).replace(':00 ', ' ')
  return `${start} – ${end}`
}

/** Shift a YYYY-MM-DD calendar key by `delta` days (no timezone math; operates on the key directly). */
function shiftYmd(ymd: string, delta: number): string {
  const parts = ymd.split('-').map(Number)
  const y = parts[0] ?? 0
  const m = parts[1] ?? 1
  const d = parts[2] ?? 1
  const next = new Date(y, m - 1, d + delta)
  return formatDateKey(next)
}

/** Heading label for the My Day card: Today / Tomorrow / Yesterday, else weekday + month/day. */
function formatMyDayHeadingLabel(ymd: string, todayKey: string): string {
  if (ymd === todayKey) return 'Today'
  if (ymd === shiftYmd(todayKey, 1)) return 'Tomorrow'
  if (ymd === shiftYmd(todayKey, -1)) return 'Yesterday'
  const parts = ymd.split('-').map(Number)
  const y = parts[0] ?? 0
  const m = parts[1] ?? 1
  const d = parts[2] ?? 1
  const date = new Date(y, m - 1, d)
  const todayParts = todayKey.split('-').map(Number)
  const todayYear = todayParts[0] ?? date.getFullYear()
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== todayYear ? 'numeric' : undefined,
  })
}

function getCentralDateFromUTC(utcString: string | null): string | null {
  if (!utcString) return null
  // Convert UTC string to Central Time date string (YYYY-MM-DD)
  const utcDate = new Date(utcString)
  // Use Intl.DateTimeFormat to get date components in Central Time
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_CALENDAR_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = formatter.formatToParts(utcDate)
  const year = parts.find(p => p.type === 'year')?.value
  const month = parts.find(p => p.type === 'month')?.value
  const day = parts.find(p => p.type === 'day')?.value
  if (year && month && day) {
    return `${year}-${month}-${day}`
  }
  return null
}

function getCentralDate(date: Date): Date {
  // Get current date in Central Time
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_CALENDAR_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = formatter.formatToParts(date)
  const year = parseInt(parts.find(p => p.type === 'year')?.value || '0', 10)
  const month = parseInt(parts.find(p => p.type === 'month')?.value || '0', 10) - 1
  const day = parseInt(parts.find(p => p.type === 'day')?.value || '0', 10)
  return new Date(year, month, day)
}

/** Green scheduled chips are a forward projection; PTO (`time_off`) still shows on all dates. */
function showScheduledSalaryProjectionForYmd(dayYmd: string, todayYmd: string): boolean {
  return dayYmd > todayYmd
}

function ncnsCalendarChipTitle(info: NcnsCalendarDayInfo): string {
  const base = 'No-call, no-show recorded for this day.'
  const d = info.details?.trim()
  if (!d) return base
  return d.length > 160 ? `${base} ${d.slice(0, 157)}…` : `${base} ${d}`
}

function formatCalendarRecordedLine(rec: { hours: number; openCount: number } | undefined): {
  text: string
  title: string
} {
  const titleBase =
    'Sum of closed clock sessions (not rejected, not revoked). Day chips list each session with job and notes when “Show recorded time” is on.'
  if (!rec || (rec.hours < 1e-6 && rec.openCount === 0)) {
    return { text: 'Recorded —', title: titleBase }
  }
  if (rec.hours < 1e-6 && rec.openCount > 0) {
    return {
      text: rec.openCount === 1 ? 'Clocked in (open)' : `Clocked in (${rec.openCount} open)`,
      title: `${titleBase} Open session(s) not counted in hours until clocked out.`,
    }
  }
  const h = rec.hours
  const value = h >= 10 ? h.toFixed(1) : h.toFixed(2)
  const openNote = rec.openCount > 0 ? ` ${rec.openCount} open session(s).` : ''
  return { text: `Recorded ${value}h`, title: titleBase + openNote }
}

function calendarRecordedHasVisibleSummary(rec: { hours: number; openCount: number } | undefined): boolean {
  return Boolean(rec && (rec.hours >= 1e-6 || rec.openCount > 0))
}

export default function Calendar() {
  const { user: authUser, role: authRole } = useAuth()
  const prefixMap = useLedgerPrefixMap()
  const mobileCalendarLayout = useMatchMedia(CALENDAR_MOBILE_CHROME_MQ)
  // An Upcoming row's layout: one line on a desk, the date on a line of its own on a phone (finding 954).
  const upcomingRow = upcomingRowLayout(mobileCalendarLayout)
  const [userName, setUserName] = useState<string | null>(null)
  const [steps, setSteps] = useState<CalendarStep[]>([])
  const [bids, setBids] = useState<CalendarBid[]>([])
  const [prospectCallbacks, setProspectCallbacks] = useState<CalendarProspectCallback[]>([])
  // Bid call-again days (v2.4426): a promised call sits on its day.
  const [bidFollowups, setBidFollowups] = useState<BidFollowupCalendarItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDayForModal, setSelectedDayForModal] = useState<Date | null>(null)
  // Escape closes the day's window as its Close press does (finding 995). The picked day under the month stays.
  useEscapeKey(selectedDayForModal != null, () => setSelectedDayForModal(null))
  /** The day picked in the month grid on a phone, listed under the grid (punch list #487). Null lists today when it is in view. */
  const [phoneDayKey, setPhoneDayKey] = useState<string | null>(null)
  const phoneDayListRef = useRef<HTMLDivElement | null>(null)
  /** Personal Time Off modal (v2.1544) — opened from the calendar's time-off chips. */
  const [personalTimeOffOpen, setPersonalTimeOffOpen] = useState(false)
  const [showMyWorkday, setShowMyWorkday] = useState(false)
  const [showRecordedTime, setShowRecordedTime] = useState(false)
  // Default off on mobile, on on desktop. Overridden by stored value once the user toggles.
  const [showWeekends, setShowWeekends] = useState(() => !mobileCalendarLayout)
  const [isSalaryLayerEligible, setIsSalaryLayerEligible] = useState(false)
  const [salaryTemplate, setSalaryTemplate] = useState<SalaryTemplateRow | null>(null)
  /** The signed-in person's rows on `person_available_hours`: a set week gives each day its own start and end. */
  const [workingHoursRows, setWorkingHoursRows] = useState<AvailableHoursAnswer[]>([])
  const [salaryOverridesByDate, setSalaryOverridesByDate] = useState<Record<string, SalaryOverrideRow>>({})
  const [timeOffRows, setTimeOffRows] = useState<UserTimeOffRow[]>([])
  const [ncnsByWorkDate, setNcnsByWorkDate] = useState<Map<string, NcnsCalendarDayInfo>>(() => new Map())
  const [recordedByWorkDate, setRecordedByWorkDate] = useState<
    Record<string, { hours: number; openCount: number }>
  >({})
  const [sessionsByWorkDate, setSessionsByWorkDate] = useState<Record<string, ClockSessionRow[]>>({})
  const [plannedByWorkDateRead, setPlannedByWorkDate] = useState<Record<string, PlannedBlockRow[]>>({})
  // Papers before a job opens (step 3): for the crew and subs, a job they still owe a paper on keeps its number here
  // and loses its name and note. A press opens the job, which opens as its prompt. The office keeps the names (call 8).
  const jobsLockedInLists = useJobsLockedInLists(authRole)
  const plannedByWorkDate = useMemo(() => {
    if (jobsLockedInLists.size === 0) return plannedByWorkDateRead
    const out: Record<string, PlannedBlockRow[]> = {}
    for (const [day, rows] of Object.entries(plannedByWorkDateRead)) {
      out[day] = rows.map((p) => (jobsLockedInLists.has(p.job_id) ? { ...p, note: null, jobs_ledger: { hcp_number: p.jobs_ledger?.hcp_number ?? '', job_name: LOCKED_ROW_NAME } } : p))
    }
    return out
  }, [plannedByWorkDateRead, jobsLockedInLists])
  const [previewJobModal, setPreviewJobModal] = useState<{
    projectId: string
    stepId: string
    dateKey: string
  } | null>(null)
  // Initialize currentMonth in Central Time
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date()
    return getCentralDate(now)
  })
  const [myDayKey, setMyDayKey] = useState<string>(() => formatDateKey(getCentralDate(new Date())))
  const jobDetailModalCtx = useJobDetailModal()

  // When the My Day card scrubs past the visible month grid, bump currentMonth so the
  // existing month-load effect refreshes plannedByWorkDate for the new range. Keyed on
  // myDayKey alone: the month arrows move currentMonth without moving My Day (v2.3840).
  useEffect(() => {
    setCurrentMonth((month) => monthAnchorForMyDay(month, myDayKey))
  }, [myDayKey])

  useEffect(() => {
    if (!authUser?.id) return
    try {
      const v = localStorage.getItem(`calendar_show_my_workday_${authUser.id}`)
      if (v !== null) setShowMyWorkday(v === 'true')
    } catch {
      /* ignore */
    }
  }, [authUser?.id])

  useEffect(() => {
    if (!authUser?.id) return
    try {
      const v = localStorage.getItem(`calendar_show_recorded_time_${authUser.id}`)
      if (v !== null) setShowRecordedTime(v === 'true')
    } catch {
      /* ignore */
    }
  }, [authUser?.id])

  useEffect(() => {
    const uid = authUser?.id
    if (!uid) {
      setNcnsByWorkDate(new Map())
      setRecordedByWorkDate({})
      setSessionsByWorkDate({})
      setPlannedByWorkDate({})
      return
    }
    const { gridStart, gridEnd } = getVisibleGridDateRange(currentMonth)
    let cancelled = false
    ;(async () => {
      try {
        const [incidentList, clockRows] = await Promise.all([
          withSupabaseRetry(
            async () =>
              await supabase
                .from('attendance_incidents')
                .select('id, work_date, created_at, details')
                .eq('subject_user_id', uid)
                .eq('incident_type', 'no_call_no_show')
                .gte('work_date', gridStart)
                .lte('work_date', gridEnd)
                .order('created_at', { ascending: false }),
            'calendar ncns incidents'
          ),
          withSupabaseRetry(
            async () =>
              await supabase
                .from('clock_sessions')
                .select(CLOCK_SESSION_CALENDAR_SELECT)
                .eq('user_id', uid)
                .gte('work_date', gridStart)
                .lte('work_date', gridEnd),
            'calendar clock sessions month'
          ),
        ])
        if (cancelled) return
        const nextNcns = new Map<string, NcnsCalendarDayInfo>()
        for (const row of incidentList ?? []) {
          const wd = row.work_date
          if (!nextNcns.has(wd)) {
            nextNcns.set(wd, {
              id: row.id,
              created_at: row.created_at,
              details: row.details ?? null,
            })
          }
        }
        setNcnsByWorkDate(nextNcns)
        const mapped = (clockRows ?? []).map((raw) =>
          calendarRawToClockSessionRow(raw as CalendarClockSessionRaw),
        )
        const activeForAgg = mapped.filter(isCalendarClockSessionActive)
        setRecordedByWorkDate(
          aggregateCalendarClockedHoursByDate(
            activeForAgg.map((r) => ({
              work_date: r.work_date,
              clocked_in_at: r.clocked_in_at,
              clocked_out_at: r.clocked_out_at,
              rejected_at: r.rejected_at,
              revoked_at: r.revoked_at,
            })),
          ),
        )
        setSessionsByWorkDate(groupActiveClockSessionsByWorkDate(mapped))
        const plannedMap: Record<string, PlannedBlockRow[]> = {}
        try {
          const plannedRows = await withSupabaseRetry(
            async () =>
              await supabase
                .from('job_schedule_blocks')
                .select('id, job_id, work_date, time_start, time_end, note, jobs_ledger(hcp_number, job_name)')
                .eq('assignee_user_id', uid)
                .gte('work_date', gridStart)
                .lte('work_date', gridEnd)
                .order('work_date', { ascending: true })
                .order('time_start', { ascending: true }),
            'calendar job_schedule_blocks month',
          )
          for (const raw of plannedRows ?? []) {
            const row = raw as PlannedBlockRow
            const k = row.work_date
            if (!plannedMap[k]) plannedMap[k] = []
            plannedMap[k].push(row)
          }
        } catch {
          /* table may not exist until migration applied */
        }
        setPlannedByWorkDate(plannedMap)
      } catch {
        if (!cancelled) {
          setNcnsByWorkDate(new Map())
          setRecordedByWorkDate({})
          setSessionsByWorkDate({})
          setPlannedByWorkDate({})
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authUser?.id, currentMonth])

  useEffect(() => {
    if (!authUser?.id) {
      setLoading(false)
      return
    }
    ;(async () => {
      const { data: userData } = await supabase
        .from('users')
        .select('name, email, role, estimator_service_type_ids')
        .eq('id', authUser.id)
        .single()
      const user = userData as { name: string; email: string | null; role: UserRole; estimator_service_type_ids?: string[] | null } | null
      if (user) {
        setUserName(user.name)
      }
      await loadAssignedSteps(user?.name ?? null)
      await loadBids(user?.role ?? null, user?.estimator_service_type_ids ?? null)
      await loadProspectCallbacks(user?.role ?? null)
      await loadBidFollowups(user?.role ?? null)
      setLoading(false)
    })()
  }, [authUser?.id])

  useEffect(() => {
    if (!authUser?.id || !userName?.trim()) {
      setIsSalaryLayerEligible(false)
      setSalaryTemplate(null)
      setSalaryOverridesByDate({})
      setTimeOffRows([])
      return
    }
    const { gridStart, gridEnd } = getVisibleGridDateRange(currentMonth)
    ;(async () => {
      try {
        const payRow = await withSupabaseRetry(
          async () =>
            supabase.from('people_pay_config').select('is_salary').eq('person_name', userName.trim()).maybeSingle(),
          'calendar pay config',
        )
        const isSalary = !!(payRow as { is_salary?: boolean } | null)?.is_salary
        if (!isSalary) {
          setIsSalaryLayerEligible(false)
          setSalaryTemplate(null)
          setSalaryOverridesByDate({})
          setTimeOffRows([])
          return
        }
        const template = await withSupabaseRetry(
          async () =>
            supabase.from('salary_work_schedule_templates').select('*').eq('user_id', authUser.id).maybeSingle(),
          'calendar salary template',
        )
        if (!template) {
          setIsSalaryLayerEligible(false)
          setSalaryTemplate(null)
          setSalaryOverridesByDate({})
          setTimeOffRows([])
          return
        }
        setIsSalaryLayerEligible(true)
        setSalaryTemplate(template)
        // The person's working hours give each day its own start and end (punch list #429). A read that fails
        // leaves the template's day, as before.
        void defaultAvailabilityIo()
          .listAnswers([authUser.id])
          .then((rows) => setWorkingHoursRows(rows))
          .catch(() => setWorkingHoursRows([]))
        const [ovList, ptoList] = await Promise.all([
          withSupabaseRetry(
            async () =>
              supabase
                .from('salary_work_schedule_day_overrides')
                .select('*')
                .eq('user_id', authUser.id)
                .gte('work_date', gridStart)
                .lte('work_date', gridEnd),
            'calendar salary overrides',
          ),
          withSupabaseRetry(
            async () =>
              supabase
                .from('user_time_off')
                .select('*')
                .eq('user_id', authUser.id)
                .lte('start_date', gridEnd)
                .gte('end_date', gridStart),
            'calendar user time off',
          ),
        ])
        const map: Record<string, SalaryOverrideRow> = {}
        for (const row of ovList ?? []) {
          map[row.work_date] = row
        }
        setSalaryOverridesByDate(map)
        setTimeOffRows(ptoList ?? [])
      } catch {
        setIsSalaryLayerEligible(false)
        setSalaryTemplate(null)
        setSalaryOverridesByDate({})
        setTimeOffRows([])
      }
    })()
  }, [authUser?.id, userName, currentMonth])

  async function loadAssignedSteps(name: string | null) {
    if (!name) {
      setSteps([])
      return
    }
    // Get all steps assigned to this user (by name match)
    const { data: stepData, error: e } = await supabase
      .from('project_workflow_steps')
      .select('id, name, workflow_id, scheduled_start_date, started_at, status')
      .eq('assigned_to_name', name.trim())
    
    if (e) {
      setError(e.message)
      return
    }
    
    if (!stepData || stepData.length === 0) {
      setSteps([])
      return
    }
    
    // Get workflows and projects
    const workflowIds = [...new Set(stepData.map((s) => s.workflow_id))]
    const { data: workflows } = await supabase
      .from('project_workflows')
      .select('id, project_id')
      .in('id', workflowIds)
    
    if (!workflows) {
      setSteps([])
      return
    }
    
    const projectIds = [...new Set(workflows.map((w) => w.project_id))]
    const { data: projects } = await supabase
      .from('projects')
      .select('id, name')
      .in('id', projectIds)
    
    if (!projects) {
      setSteps([])
      return
    }
    
    const workflowToProject = new Map<string, string>()
    workflows.forEach((w) => workflowToProject.set(w.id, w.project_id))
    const projectMap = new Map<string, string>()
    projects.forEach((p) => projectMap.set(p.id, p.name))
    
    const calendarSteps: CalendarStep[] = stepData.map((s) => {
      const projectId = workflowToProject.get(s.workflow_id)
      const projectName = projectId ? projectMap.get(projectId) : 'Unknown'
      return {
        id: s.id,
        name: s.name,
        project_id: projectId ?? '',
        project_name: projectName ?? 'Unknown',
        scheduled_start_date: s.scheduled_start_date,
        started_at: s.started_at,
        status: s.status,
      }
    })
    
    setSteps(calendarSteps)
  }

  async function loadBids(userRole: UserRole | null, estServiceTypeIds: string[] | null) {
    // Only show bids for users who can access the Bids page
    if (userRole !== 'dev' && userRole !== 'master_technician' && !isAssistantLike(userRole) && userRole !== 'estimator') {
      setBids([])
      return
    }
    // Include bids where outcome is null OR outcome != 'lost' (SQL excludes null from neq)
    let query = supabase
      .from('bids')
      .select('id, project_name, bid_due_date, bid_date_sent, service_type_id, estimator_id, created_by, service_type:service_types(name)')
      .not('bid_due_date', 'is', null)
      .or('outcome.is.null,outcome.neq.lost')
    if (userRole === 'estimator' && estServiceTypeIds && estServiceTypeIds.length > 0) {
      query = query.in('service_type_id', estServiceTypeIds)
    }
    const [{ data: bidData, error: bidError }, twinIds] = await Promise.all([query, fetchTwinUserIds()])
    if (bidError) {
      setError(bidError.message)
      return
    }
    if (!bidData) {
      setBids([])
      return
    }
    // Tier-2 #19 (J15-F12): "Bid due" entries are people bids only — the twin fleet's backtest
    // specimens (44 of this month's 66 at the walk) stay on the Robot Board, not the calendar.
    const peopleBidRows = partitionBidsByScope(
      bidData as Array<{
        id: string
        project_name: string | null
        bid_due_date: string
        bid_date_sent: string | null
        service_type_id: string
        estimator_id: string | null
        created_by: string | null
        service_type: { name: string } | null
      }>,
      twinIds,
    ).people
    const calendarBids: CalendarBid[] = peopleBidRows.map((b) => ({
      id: b.id,
      project_name: b.project_name ?? 'Untitled',
      bid_due_date: b.bid_due_date,
      bid_date_sent: b.bid_date_sent ?? null,
      service_type_name: b.service_type?.name ?? '',
    }))
    setBids(calendarBids)
  }

  async function loadProspectCallbacks(userRole: UserRole | null) {
    if (userRole !== 'dev' && userRole !== 'master_technician' && !isAssistantLike(userRole)) {
      setProspectCallbacks([])
      return
    }
    if (!authUser?.id) return
    const { data, error } = await supabase
      .from('prospect_callbacks')
      .select('id, prospect_id, callback_date, title')
      .eq('user_id', authUser.id)
    if (error) {
      setProspectCallbacks([])
      return
    }
    setProspectCallbacks((data ?? []) as CalendarProspectCallback[])
  }

  /** Promised bid calls, for the people who work the Call queue. Fail-soft: the calendar still draws without them. */
  async function loadBidFollowups(userRole: UserRole | null) {
    if (userRole !== 'dev' && userRole !== 'master_technician' && !isAssistantLike(userRole) && userRole !== 'estimator') {
      setBidFollowups([])
      return
    }
    try {
      setBidFollowups(bidFollowupCalendarItems(await loadBidFollowupRows()))
    } catch {
      setBidFollowups([])
    }
  }

  function getBidFollowupsForDate(date: Date): BidFollowupCalendarItem[] {
    const dateKey = formatDateKey(date)
    return bidFollowups.filter((f) => f.dateKey === dateKey)
  }

  function getStepsForDate(date: Date): CalendarStep[] {
    const dateKey = formatDateKey(date)
    return steps.filter((s) => {
      // Convert UTC timestamps to Central Time before extracting date part
      // scheduled_start_date might be a date string (YYYY-MM-DD) or a timestamp
      let stepDate: string | null = null
      if (s.scheduled_start_date) {
        // If it contains 'T', it's a timestamp; otherwise it's already a date string
        if (s.scheduled_start_date.includes('T')) {
          stepDate = getCentralDateFromUTC(s.scheduled_start_date)
        } else {
          stepDate = s.scheduled_start_date
        }
      } else if (s.started_at) {
        stepDate = getCentralDateFromUTC(s.started_at)
      }
      return stepDate === dateKey
    })
  }

  function getBidsForDate(date: Date): CalendarBid[] {
    const dateKey = formatDateKey(date)
    return bids.filter((b) => {
      // Treat bid_due_date as calendar date (YYYY-MM-DD); avoid timezone conversion
      const bidDate = b.bid_due_date.slice(0, 10)
      return bidDate === dateKey
    })
  }

  function getCallbacksForDate(date: Date): CalendarProspectCallback[] {
    const dateKey = formatDateKey(date)
    return prospectCallbacks.filter((cb) => {
      const cbDate = getCentralDateFromUTC(cb.callback_date)
      return cbDate === dateKey
    })
  }

  function getStepDateKey(step: CalendarStep): string | null {
    if (step.scheduled_start_date) {
      return step.scheduled_start_date.includes('T')
        ? getCentralDateFromUTC(step.scheduled_start_date)
        : step.scheduled_start_date.slice(0, 10)
    }
    if (step.started_at) return getCentralDateFromUTC(step.started_at)
    return null
  }

  function getWorkdayResolutionForDate(date: Date) {
    return resolveCalendarWorkday({
      workDateYmd: formatDateKey(date),
      timeOffRows,
      template: salaryTemplate,
      overrideForDate: salaryOverridesByDate[formatDateKey(date)],
      workingDay: workingHoursRows.length ? workingDayForClock(workingHoursRows, formatDateKey(date)) : null,
    })
  }

  function buildUpcomingList(): UpcomingListItem[] {
    const items: UpcomingListItem[] = []
    steps.forEach((s) => {
      const key = getStepDateKey(s)
      if (key && key >= todayKey) items.push({ dateKey: key, type: 'step', step: s })
    })
    bids.forEach((b) => {
      const key = b.bid_due_date.slice(0, 10)
      if (key >= todayKey) items.push({ dateKey: key, type: 'bid', bid: b })
    })
    prospectCallbacks.forEach((cb) => {
      const key = getCentralDateFromUTC(cb.callback_date)
      if (key && key >= todayKey) items.push({ dateKey: key, type: 'callback', callback: cb })
    })
    bidFollowups.forEach((f) => {
      if (f.dateKey >= todayKey) items.push({ dateKey: f.dateKey, type: 'bid_followup', followup: f })
    })
    if (isSalaryLayerEligible) {
      timeOffRows.forEach((r) => {
        if (r.end_date >= todayKey) items.push({ dateKey: r.start_date, type: 'time_off', timeOff: r })
      })
      Object.values(salaryOverridesByDate).forEach((ov) => {
        const key = ov.work_date
        if (key >= todayKey && (ov.mode != null || ov.segment_a_start_local != null)) {
          items.push({ dateKey: key, type: 'salary_override', workDate: key })
        }
      })
    }
    items.sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    return items
  }

  function formatUpcomingDate(dateKey: string): string {
    const parts = dateKey.split('-').map(Number)
    const y = parts[0] ?? 0
    const m = parts[1] ?? 1
    const d = parts[2] ?? 1
    const date = new Date(y, m - 1, d)
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: date.getFullYear() !== centralNow.getFullYear() ? 'numeric' : undefined })
  }

  function prevMonth() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))
  }

  function nextMonth() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))
  }

  function today() {
    const now = new Date()
    const central = getCentralDate(now)
    setCurrentMonth(central)
    setMyDayKey(formatDateKey(central))
  }

  function renderShowMyWorkdayToggle() {
    return (
      <label
        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.875rem', cursor: 'pointer', userSelect: 'none' }}
        title="Scheduled (green) hours show from tomorrow onward only. Unpaid time off appears on all days. Use recorded time for past days."
      >
        <input
          type="checkbox"
          checked={showMyWorkday}
          onChange={(e) => {
            const on = e.target.checked
            setShowMyWorkday(on)
            if (authUser?.id) {
              try {
                localStorage.setItem(`calendar_show_my_workday_${authUser.id}`, String(on))
              } catch {
                /* ignore */
              }
            }
          }}
        />
        <span>
          Workday <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>· hours from tomorrow</span>
        </span>
      </label>
    )
  }

  function renderShowRecordedTimeToggle() {
    return (
      <label
        title="Daily total plus per-session chips for your clock time (not rejected or revoked), with job/bid label and focus notes. Times in Central."
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontSize: '0.875rem',
          cursor: 'pointer',
          userSelect: 'none',
        }}
      >
        <input
          type="checkbox"
          checked={showRecordedTime}
          onChange={(e) => {
            const on = e.target.checked
            setShowRecordedTime(on)
            if (authUser?.id) {
              try {
                localStorage.setItem(`calendar_show_recorded_time_${authUser.id}`, String(on))
              } catch {
                /* ignore */
              }
            }
          }}
        />
        Recorded time
      </label>
    )
  }

  function renderShowWeekendsToggle() {
    return (
      <label
        title="Hide Saturday and Sunday columns from the month grid. Day picks and scrubbing still work for any date you can reach."
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontSize: '0.875rem',
          cursor: 'pointer',
          userSelect: 'none',
        }}
      >
        <input
          type="checkbox"
          checked={showWeekends}
          onChange={(e) => {
            setShowWeekends(e.target.checked)
          }}
        />
        Weekends
      </label>
    )
  }

  function renderPlannedWorkChips(planned: PlannedBlockRow[], opts?: { onChipClick?: () => void }) {
    if (planned.length === 0) {
      return <EmptyState compact {...calendarMyDayEmptyWords(authRole != null && CAN_VIEW_SCHEDULE_DISPATCH_ROLES.has(authRole))} />
    }
    return (
      <ul
        style={{
          listStyle: 'none',
          padding: 0,
          margin: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
        }}
      >
        {planned.map((p) => {
          const jl = p.jobs_ledger
          const label =
            jl && ((jl.hcp_number ?? '').trim() || (jl.job_name ?? '').trim())
              ? `${(jl.hcp_number ?? '').trim() || '—'} · ${(jl.job_name ?? '').trim()}`
              : 'Job'
          const canOpenJob = !!jobDetailModalCtx && !!p.job_id
          const noteText = (p.note ?? '').trim()
          const chipStyle = {
            fontSize: '0.875rem',
            padding: '0.5rem 0.75rem',
            background: '#eef2ff',
            border: '1px solid var(--border-indigo-soft)',
            borderRadius: 4,
            color: '#312e81',
            textAlign: 'center',
          } as const
          const chipBody = (
            <>
              <strong>{jobsLockedInLists.has(p.job_id) ? <LockedJobText jobId={p.job_id} /> : label}</strong>
              <div style={{ marginTop: 4 }}>{scheduleFormatWindow(p.time_start, p.time_end)} Central</div>
              {noteText ? (
                <div
                  style={{
                    marginTop: 6,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    color: '#4338ca',
                    fontSize: '0.8125rem',
                  }}
                >
                  {noteText}
                </div>
              ) : null}
            </>
          )
          if (canOpenJob) {
            return (
              <li key={p.id} style={chipStyle}>
                <button
                  type="button"
                  onClick={() => {
                    opts?.onChipClick?.()
                    jobDetailModalCtx?.openJobDetail({ jobId: p.job_id })
                  }}
                  style={{
                    background: 'transparent',
                    border: 0,
                    padding: 0,
                    margin: 0,
                    textAlign: 'center',
                    color: 'inherit',
                    font: 'inherit',
                    cursor: 'pointer',
                    width: '100%',
                  }}
                >
                  {chipBody}
                </button>
              </li>
            )
          }
          return (
            <li key={p.id} style={chipStyle}>
              {chipBody}
            </li>
          )
        })}
      </ul>
    )
  }

  if (loading) return <p>Loading...</p>
  if (error) return <p style={{ color: 'var(--text-red-700)' }}>{error}</p>

  const days = getDaysInMonth(currentMonth)
  const visibleDays = showWeekends
    ? days
    : days.filter((d) => {
        const dow = d.getDay()
        return dow !== 0 && dow !== 6
      })
  const dayHeaders = showWeekends
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  const gridColumns = showWeekends ? 'repeat(7, 1fr)' : 'repeat(5, 1fr)'
  const monthName = currentMonth.toLocaleString('default', { month: 'long', year: 'numeric', timeZone: APP_CALENDAR_TZ })
  const now = new Date()
  const centralNow = getCentralDate(now)
  const todayKey = formatDateKey(centralNow)
  const isCurrentMonth = currentMonth.getMonth() === centralNow.getMonth() && currentMonth.getFullYear() === centralNow.getFullYear()

  // The month grid on a phone (punch list #487): a cell says a count in words, and a tap lists the day under the grid.
  const phoneWorkdayOf = (day: Date) => (showMyWorkday && isSalaryLayerEligible ? getWorkdayResolutionForDate(day) : null)
  const phoneDayCounts = (day: Date): MonthCellCounts => {
    const dk = formatDateKey(day)
    const wd = phoneWorkdayOf(day)
    return {
      bids: getBidsForDate(day).length,
      stages: getStepsForDate(day).length,
      callbacks: getCallbacksForDate(day).length,
      followups: getBidFollowupsForDate(day).length,
      timeOff: wd?.kind === 'time_off' ? wd.kindLabel : '',
      noShow: ncnsByWorkDate.get(dk) != null,
      planned: (plannedByWorkDate[dk] ?? []).length,
      workday: wd?.kind === 'scheduled' && wd.blocks.length > 0 && showScheduledSalaryProjectionForYmd(dk, todayKey),
      recorded: showRecordedTime && (calendarRecordedHasVisibleSummary(recordedByWorkDate[dk]) || (sessionsByWorkDate[dk] ?? []).length > 0),
    }
  }
  /** The day's rows, each whole: what is due, then time off. The rest of the day is read in the day window. */
  const phoneDayRows = (day: Date): CalendarPhoneDayRow[] => {
    const dk = formatDateKey(day)
    const rows: CalendarPhoneDayRow[] = []
    for (const bid of getBidsForDate(day)) {
      const status = getBidSubmissionStatus(bid)
      rows.push({
        key: `b-${bid.id}`,
        kind: 'bid',
        name: bid.project_name,
        sub: bid.service_type_name ? `Bid due · ${bid.service_type_name}` : 'Bid due',
        status: { words: status, color: status === 'not sent' ? 'var(--text-red-600)' : 'var(--text-green-700)' },
        to: `/bids?bidId=${bid.id}&tab=submission-followup`,
      })
    }
    for (const step of getStepsForDate(day)) {
      const done = step.status === 'completed' || step.status === 'approved'
      rows.push({
        key: `s-${step.id}`,
        kind: 'stage',
        name: step.name,
        sub: `Stage · ${step.project_name}`,
        status: done
          ? { words: step.status, color: 'var(--text-green-700)' }
          : step.status === 'rejected'
            ? { words: 'rejected', color: 'var(--text-red-600)' }
            : step.status === 'skipped'
              ? { words: 'skipped', color: 'var(--text-muted)' }
              : undefined,
        onPress: () => setPreviewJobModal({ projectId: step.project_id, stepId: step.id, dateKey: dk }),
      })
    }
    for (const cb of getCallbacksForDate(day)) {
      rows.push({ key: `c-${cb.id}`, kind: 'callback', name: cb.title ?? 'Call back', sub: 'Prospect callback', to: `/prospects?tab=follow-up&prospect_id=${cb.prospect_id}` })
    }
    for (const f of getBidFollowupsForDate(day)) {
      rows.push({ key: `bf-${f.bidId}`, kind: 'followup', name: f.title, sub: 'Bid follow-up', to: '/bids?tab=call-queue' })
    }
    const wd = phoneWorkdayOf(day)
    if (wd?.kind === 'time_off') {
      rows.push({ key: 'timeoff', kind: 'timeOff', name: wd.kindLabel, sub: wd.note?.trim() || 'Time off', onPress: () => setPersonalTimeOffOpen(true) })
    }
    return rows
  }
  // The picked day while it is in view, else today while it is.
  const phoneShownDay = mobileCalendarLayout
    ? (visibleDays.find((d) => formatDateKey(d) === phoneDayKey) ?? visibleDays.find((d) => formatDateKey(d) === todayKey) ?? null)
    : null
  const phoneShownKey = phoneShownDay ? formatDateKey(phoneShownDay) : null
  const pickPhoneDay = (day: Date) => {
    setPhoneDayKey(formatDateKey(day))
    // On a busy month the list sits under the fold: bring it into view, and move nothing when it already is.
    requestAnimationFrame(() => phoneDayListRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }))
  }

  return (
    <div>
      {authRole && CAN_VIEW_SCHEDULE_DISPATCH_ROLES.has(authRole) ? (
        // Journey map J18-K1 P6 (kept, hidden in place): this page is a personal
        // day + bid-deadline calendar, not a dispatch surface — say where that is.
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', margin: '0 0 0.75rem' }}>
          Putting people on jobs happens on the <Link to="/schedule-dispatch">Schedule hub</Link> — this page is your own
          day and bid due dates.
        </p>
      ) : null}
      {!userName && (
        <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
          No stages assigned. Stages are assigned by name in workflow steps.
        </p>
      )}
      
      {!loading && (
        <>
          {authUser?.id ? (
            <div
              aria-label="My day planned work"
              style={{
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '0.75rem',
                marginBottom: '1rem',
                background: 'var(--surface)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.5rem',
                }}
              >
                <button
                  type="button"
                  aria-label="Previous day"
                  onClick={() => setMyDayKey((k) => shiftYmd(k, -1))}
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem' }}
                >
                  ←
                </button>
                <div
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    fontWeight: 600,
                    fontSize: '0.9375rem',
                  }}
                >
                  My Day · {formatMyDayHeadingLabel(myDayKey, todayKey)}
                </div>
                <button
                  type="button"
                  aria-label="Next day"
                  onClick={() => setMyDayKey((k) => shiftYmd(k, 1))}
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem' }}
                >
                  →
                </button>
              </div>
              {renderPlannedWorkChips(plannedByWorkDate[myDayKey] ?? [])}
            </div>
          ) : null}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <button type="button" onClick={prevMonth} style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem' }}>
                ←
              </button>
              <h2 style={{ margin: 0, fontSize: '1.25rem', minWidth: monthNameMinWidth(mobileCalendarLayout), textAlign: 'center' }}>{monthName}</h2>
              <button type="button" onClick={nextMonth} style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem' }}>
                →
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              {isSalaryLayerEligible && !mobileCalendarLayout ? renderShowMyWorkdayToggle() : null}
              {authUser?.id && !mobileCalendarLayout ? renderShowRecordedTimeToggle() : null}
              {!mobileCalendarLayout ? renderShowWeekendsToggle() : null}
              <button type="button" onClick={today} style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem' }}>
                Today
              </button>
            </div>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: gridColumns, gap: '1px', background: 'var(--bg-200)', border: '1px solid var(--border)' }}>
            {dayHeaders.map((day) => (
              <div key={day} style={{ background: 'var(--surface)', padding: '0.5rem', textAlign: 'center', fontWeight: 500, fontSize: '0.875rem' }}>
                {day}
              </div>
            ))}
            {visibleDays.map((day, idx) => {
              const daySteps = getStepsForDate(day)
              const dayBids = getBidsForDate(day)
              const dayCallbacks = getCallbacksForDate(day)
              const dayBidFollowups = getBidFollowupsForDate(day)
              const isToday = formatDateKey(day) === todayKey && isCurrentMonth
              const isCurrentMonthDay = day.getMonth() === currentMonth.getMonth()
              // On a phone the cell says a count in words in place of every chip, and a tap lists the day (punch list #487).
              const phoneLines = mobileCalendarLayout ? monthCellLines(phoneDayCounts(day)) : null
              const isPhonePicked = phoneLines != null && phoneShownKey === formatDateKey(day)
              const openDay = () => (phoneLines ? pickPhoneDay(day) : setSelectedDayForModal(day))
              return (
                <div
                  key={idx}
                  className="calendar-grid-day"
                  role="button"
                  tabIndex={0}
                  aria-label={calendarGridDayAriaLabel(day, phoneLines ? monthCellWordsJoined(phoneLines) : undefined)}
                  aria-pressed={phoneLines ? isPhonePicked : undefined}
                  onClick={openDay}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDay() } }}
                  style={
                    phoneLines
                      ? {
                          // A busy day makes its week taller: the words wrap and are never cut.
                          minHeight: 58,
                          minWidth: 0,
                          padding: showWeekends ? '4px 2px' : '4px 3px',
                          // A ring drawn inside the cell, never a border: a border would take width from the words.
                          boxShadow: isPhonePicked ? 'inset 0 0 0 2px var(--text-strong)' : isToday ? `inset 0 0 0 2px ${CALENDAR_DAY_ACCENT}` : undefined,
                          background: isPhonePicked ? 'var(--bg-blue-tint)' : undefined,
                          display: 'flex',
                          flexDirection: 'column',
                          cursor: 'pointer',
                        }
                      : {
                          height: 120,
                          minHeight: 120,
                          maxHeight: 120,
                          padding: '0.5rem',
                          border: isToday ? `2px solid ${CALENDAR_DAY_ACCENT}` : 'none',
                          display: 'flex',
                          flexDirection: 'column',
                          overflow: 'hidden',
                          cursor: 'pointer',
                        }
                  }
                >
                  <div
                    style={{
                      fontSize: '0.875rem',
                      color: isCurrentMonthDay ? CALENDAR_DAY_NUMERAL : CALENDAR_DAY_NUMERAL_OTHER_MONTH,
                      fontWeight: isToday ? 600 : 400,
                      marginBottom: '0.25rem',
                      flexShrink: 0,
                    }}
                  >
                    {day.getDate()}
                  </div>
                  {phoneLines ? (
                    <CalendarPhoneCellLines lines={phoneLines} tight={showWeekends} />
                  ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', overflow: 'auto', flex: 1, minHeight: 0 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {daySteps.map((step) => (
                      <div
                        key={step.id}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation()
                          setPreviewJobModal({
                            projectId: step.project_id,
                            stepId: step.id,
                            dateKey: formatDateKey(day),
                          })
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            e.stopPropagation()
                            setPreviewJobModal({
                              projectId: step.project_id,
                              stepId: step.id,
                              dateKey: formatDateKey(day),
                            })
                          }
                        }}
                        style={{
                          fontSize: '0.75rem',
                          padding: '2px 4px',
                          background:
                            step.status === 'completed' || step.status === 'approved'
                              ? 'var(--bg-green-tint)'
                              : step.status === 'skipped'
                                ? 'var(--bg-muted)'
                                : step.status === 'rejected'
                                  ? 'var(--bg-red-tint)'
                                  : CALENDAR_DAY_HOVER_BG,
                          color: 'var(--text-strong)',
                          borderRadius: 3,
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          cursor: 'pointer',
                        }}
                        title={`${step.name} - ${step.project_name} — click for job preview`}
                      >
                        <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {step.name}
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {step.project_name}
                        </div>
                        <Link
                          to={`/workflows/${step.project_id}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            fontSize: '0.625rem',
                            color: 'var(--text-link)',
                            marginTop: 2,
                            textDecoration: 'underline',
                          }}
                        >
                          Workflow
                        </Link>
                      </div>
                    ))}
                    {dayBids.map((bid) => {
                      const status = getBidSubmissionStatus(bid)
                      return (
                      <Link
                        key={bid.id}
                        to={`/bids?bidId=${bid.id}&tab=submission-followup`}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          fontSize: '0.75rem',
                          padding: '2px 4px',
                          background: 'var(--bg-amber-100)',
                          color: 'var(--text-amber-800)',
                          textDecoration: 'none',
                          borderRadius: 3,
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                        title={`Bid due: ${bid.project_name}${bid.service_type_name ? ` (${bid.service_type_name})` : ''} — ${status}`}
                      >
                        <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          Bid due: {bid.project_name}
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: 'var(--text-amber-700)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          {bid.service_type_name ? (
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bid.service_type_name}</span>
                          ) : (
                            <span />
                          )}
                          <span style={{ flexShrink: 0, fontStyle: 'italic', color: getBidSubmissionStatusColor(status) }}>
                            [{status}]
                          </span>
                        </div>
                      </Link>
                    )})}
                    {dayCallbacks.map((cb) => (
                      <Link
                        key={cb.id}
                        to={`/prospects?tab=follow-up&prospect_id=${cb.prospect_id}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          fontSize: '0.75rem',
                          padding: '2px 4px',
                          background: 'var(--bg-indigo-100)',
                          color: 'var(--text-indigo-800)',
                          textDecoration: 'none',
                          borderRadius: 3,
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                        title={cb.title ?? 'Prospect callback'}
                      >
                        <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {cb.title ?? 'Call back'}
                        </div>
                        <div style={{ fontSize: '0.6875rem' }}>Prospect</div>
                      </Link>
                    ))}
                    {dayBidFollowups.map((f) => (
                      <Link
                        key={`bf-${f.bidId}`}
                        to="/bids?tab=call-queue"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          fontSize: '0.75rem',
                          padding: '2px 4px',
                          background: 'var(--bg-blue-tint)',
                          color: 'var(--text-blue-800)',
                          textDecoration: 'none',
                          borderRadius: 3,
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                        title={`Call again: ${f.title}`}
                      >
                        <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {'☎'} {f.title}
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: 'var(--text-blue-700)' }}>Bid follow-up</div>
                      </Link>
                    ))}
                    </div>
                    <div
                      style={{
                        // stretch, not center: centered flex children size to their
                        // full text width, overflow narrow phone cells on BOTH sides,
                        // and get clipped at both edges by the cell's overflow:hidden
                        // (the chips' own ellipsis never engages). Stretched chips
                        // clamp to the cell and ellipsize; short badges (NCNS,
                        // Recorded, +N) re-center themselves with alignSelf.
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        gap: 2,
                        marginTop: 'auto',
                        flexShrink: 0,
                        minWidth: 0,
                      }}
                    >
                    {showMyWorkday &&
                      isSalaryLayerEligible &&
                      (() => {
                        const wd = getWorkdayResolutionForDate(day)
                        if (wd.kind === 'none') return null
                        if (wd.kind === 'time_off') {
                          // Opens the Personal Time Off modal in place (v2.1544) — the
                          // Settings section it used to deep-link to moved to a modal.
                          return (
                            <button
                              key="workday-timeoff"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setPersonalTimeOffOpen(true)
                              }}
                              style={{
                                fontSize: '0.75rem',
                                padding: '2px 4px',
                                background: '#f3e8ff',
                                color: '#6b21a8',
                                border: 'none',
                                borderRadius: 3,
                                overflow: 'hidden',
                                fontWeight: 500,
                                cursor: 'pointer',
                                textAlign: 'left',
                                fontFamily: 'inherit',
                              }}
                              title={wd.note ?? wd.kindLabel}
                            >
                              {wd.kindLabel}
                            </button>
                          )
                        }
                        const dayKey = formatDateKey(day)
                        if (!showScheduledSalaryProjectionForYmd(dayKey, todayKey)) return null
                        return wd.blocks.map((b, idx) => (
                          <Link
                            key={`workday-${wd.source}-${idx}`}
                            to="/settings#settings-salary-workday"
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              fontSize: '0.75rem',
                              padding: '2px 4px',
                              background: 'var(--bg-emerald-tint)',
                              color: 'var(--text-emerald-800)',
                              textDecoration: 'none',
                              borderRadius: 3,
                              overflow: 'hidden',
                              fontWeight: 500,
                              textAlign: 'center',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={`Workday (${wd.source})${b.segmentIndex ? ` · block ${b.segmentIndex}` : ''}`}
                          >
                            {b.label}
                          </Link>
                        ))
                      })()}
                    {(() => {
                      const dk = formatDateKey(day)
                      const ncns = ncnsByWorkDate.get(dk)
                      return ncns ? (
                        <span
                          key="ncns-chip"
                          role="note"
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            fontSize: '0.75rem',
                            padding: '2px 4px',
                            background: 'var(--bg-orange-tint)',
                            color: 'var(--text-orange-800)',
                            borderRadius: 3,
                            fontWeight: 600,
                            border: '1px solid var(--border-orange)',
                            alignSelf: 'center',
                            maxWidth: '100%',
                          }}
                          title={ncnsCalendarChipTitle(ncns)}
                        >
                          NCNS
                        </span>
                      ) : null
                    })()}
                    {showRecordedTime
                      ? (() => {
                          const dk = formatDateKey(day)
                          const rec = recordedByWorkDate[dk]
                          if (!calendarRecordedHasVisibleSummary(rec)) return null
                          const { text, title } = formatCalendarRecordedLine(rec)
                          return (
                            <span
                              key="recorded-chip"
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                fontSize: '0.6875rem',
                                padding: '2px 4px',
                                color: 'var(--text-600)',
                                borderRadius: 3,
                                fontWeight: 500,
                                alignSelf: 'center',
                                maxWidth: '100%',
                                textAlign: 'center',
                              }}
                              title={title}
                            >
                              {text}
                            </span>
                          )
                        })()
                      : null}
                    {showRecordedTime
                      ? (() => {
                          const dk = formatDateKey(day)
                          const daySessions = sessionsByWorkDate[dk] ?? []
                          if (daySessions.length === 0) return null
                          const cap = CALENDAR_SESSION_CHIP_CAP
                          const visible = daySessions.slice(0, cap)
                          const more = daySessions.length - visible.length
                          const nowMs = Date.now()
                          return (
                            <>
                              {visible.map((s) => (
                                <span
                                  key={s.id}
                                  role="note"
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    fontSize: '0.625rem',
                                    padding: '2px 4px',
                                    background: 'var(--bg-muted)',
                                    color: 'var(--text-700)',
                                    borderRadius: 3,
                                    border: '1px solid var(--border)',
                                    lineHeight: 1.25,
                                    display: 'block',
                                    overflow: 'hidden',
                                  }}
                                  title={`${calendarSessionChipTooltip(s, prefixMap)} | ${formatSessionRangeCentral(s.clocked_in_at, s.clocked_out_at)} · ${formatCalendarSessionDurationCompact(s, nowMs)}`}
                                >
                                  <span
                                    style={{
                                      fontWeight: 600,
                                      display: 'block',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {calendarSessionChipLabel(s, prefixMap)}
                                  </span>
                                  <span
                                    style={{
                                      display: 'block',
                                      color: 'var(--text-muted)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {formatSessionRangeCentral(s.clocked_in_at, s.clocked_out_at)}
                                  </span>
                                </span>
                              ))}
                              {more > 0 ? (
                                <span
                                  role="note"
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    fontSize: '0.6875rem',
                                    padding: '2px 4px',
                                    color: 'var(--text-600)',
                                    fontWeight: 600,
                                    alignSelf: 'center',
                                  }}
                                  title={`${more} more clock session(s) — open day for full list`}
                                >
                                  +{more}
                                </span>
                              ) : null}
                            </>
                          )
                        })()
                      : null}
                    {(() => {
                      const dk = formatDateKey(day)
                      const dayPlanned = plannedByWorkDate[dk] ?? []
                      if (dayPlanned.length === 0) return null
                      const cap = CALENDAR_PLAN_CHIP_CAP
                      const visible = dayPlanned.slice(0, cap)
                      const more = dayPlanned.length - visible.length
                      return (
                        <>
                          {visible.map((p) => {
                            const jl = p.jobs_ledger
                            const hcp = (jl?.hcp_number ?? '').trim()
                            const jobName = (jl?.job_name ?? '').trim()
                            const labelSeparator = mobileCalendarLayout ? ' ' : ' · '
                            const label =
                              jl && (hcp || jobName)
                                ? `${hcp || '—'}${labelSeparator}${jobName}`
                                : 'Planned'
                            const timeWindow = mobileCalendarLayout
                              ? compactScheduleWindow(p.time_start, p.time_end)
                              : scheduleFormatWindow(p.time_start, p.time_end)
                            return (
                              <span
                                key={p.id}
                                role="note"
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  fontSize: '0.625rem',
                                  padding: '2px 4px',
                                  background: '#eef2ff',
                                  // My Day's chip pair: the chip stays light in dark, so its words stay dark (v2.5981).
                                  color: '#312e81',
                                  borderRadius: 3,
                                  border: '1px solid var(--border-indigo-soft)',
                                  lineHeight: 1.25,
                                  display: 'block',
                                  overflow: 'hidden',
                                  textAlign: 'center',
                                }}
                                title={`${label} · ${scheduleFormatWindow(p.time_start, p.time_end)} (Central)`}
                              >
                                <span
                                  style={{
                                    fontWeight: 600,
                                    display: 'block',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {jobsLockedInLists.has(p.job_id) ? <LockedJobText jobId={p.job_id} /> : label}
                                </span>
                                <span style={{ display: 'block', color: '#4f46e5' }}>
                                  {timeWindow}
                                </span>
                              </span>
                            )
                          })}
                          {more > 0 ? (
                            <span
                              role="note"
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                fontSize: '0.6875rem',
                                padding: '2px 4px',
                                color: 'var(--text-indigo-800)',
                                fontWeight: 600,
                                alignSelf: 'center',
                              }}
                              title={`${more} more planned block(s) — open day for list`}
                            >
                              +{more}
                            </span>
                          ) : null}
                        </>
                      )
                    })()}
                    </div>
                  </div>
                  )}
                </div>
              )
            })}
          </div>

          {mobileCalendarLayout ? (
            <div ref={phoneDayListRef}>
              {phoneShownDay ? (
                <CalendarPhoneDayList
                  dayWords={formatUpcomingDate(formatDateKey(phoneShownDay))}
                  rows={phoneDayRows(phoneShownDay)}
                  lines={monthCellLines(phoneDayCounts(phoneShownDay))}
                  onOpenDay={() => setSelectedDayForModal(phoneShownDay)}
                />
              ) : (
                <CalendarPhoneDayHint />
              )}
            </div>
          ) : null}

          {authUser?.id && mobileCalendarLayout ? (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '1rem',
                marginTop: '0.75rem',
                marginBottom: '0.5rem',
              }}
            >
              {isSalaryLayerEligible ? renderShowMyWorkdayToggle() : null}
              {renderShowRecordedTimeToggle()}
              {renderShowWeekendsToggle()}
            </div>
          ) : null}

          {selectedDayForModal && (() => {
            const modalSteps = getStepsForDate(selectedDayForModal)
            const modalBids = getBidsForDate(selectedDayForModal)
            const modalCallbacks = getCallbacksForDate(selectedDayForModal)
            const modalBidFollowups = getBidFollowupsForDate(selectedDayForModal)
            const modalWorkday = showMyWorkday && isSalaryLayerEligible ? getWorkdayResolutionForDate(selectedDayForModal) : { kind: 'none' as const }
            const modalDateStr = formatUpcomingDate(formatDateKey(selectedDayForModal))
            const modalDayKey = formatDateKey(selectedDayForModal)
            const showModalScheduled = showScheduledSalaryProjectionForYmd(modalDayKey, todayKey)
            const modalHasVisibleSalarySection =
              modalWorkday.kind === 'time_off' ||
              (modalWorkday.kind === 'scheduled' && showModalScheduled)
            const modalNcns = ncnsByWorkDate.get(modalDayKey)
            const modalRec = recordedByWorkDate[modalDayKey]
            const modalRecordedVisible = calendarRecordedHasVisibleSummary(modalRec)
            const modalRecordedFmt = formatCalendarRecordedLine(modalRec)
            const modalSessions = sessionsByWorkDate[modalDayKey] ?? []
            const modalPlanned = plannedByWorkDate[modalDayKey] ?? []
            const hasItems =
              modalSteps.length > 0 ||
              modalBids.length > 0 ||
              modalCallbacks.length > 0 ||
              modalBidFollowups.length > 0 ||
              modalHasVisibleSalarySection ||
              modalNcns != null ||
              (showRecordedTime && modalRecordedVisible) ||
              (showRecordedTime && modalSessions.length > 0) ||
              modalPlanned.length > 0
            return (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 750,
                  paddingTop: 'var(--app-top-chrome, 0px)',
                }}
                onClick={() => setSelectedDayForModal(null)}
              >
                <div role="dialog" aria-modal="true"
                  style={{
                    background: 'var(--surface)',
                    borderRadius: 8,
                    padding: '1.5rem',
                    maxWidth: 480,
                    width: '90%',
                    maxHeight: 'min(80vh, 100%)',
                    overflow: 'auto',
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.125rem' }}>{modalDateStr}</h3>
                    <button
                      type="button"
                      onClick={() => setSelectedDayForModal(null)}
                      style={{ padding: '0.25rem 0.5rem', background: 'var(--bg-muted)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}
                    >
                      Close
                    </button>
                  </div>
                  {!hasItems ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>No items on this day.</p>
                  ) : (
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      {modalWorkday.kind === 'time_off' && (
                        <li style={{ marginBottom: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDayForModal(null)
                              setPersonalTimeOffOpen(true)
                            }}
                            style={{
                              display: 'block',
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.5rem 0.75rem',
                              background: '#f3e8ff',
                              color: '#6b21a8',
                              borderRadius: 4,
                              border: '1px solid #e9d5ff',
                              cursor: 'pointer',
                              fontFamily: 'inherit',
                              fontSize: 'inherit',
                            }}
                          >
                            <div style={{ fontWeight: 600 }}>{modalWorkday.kindLabel}</div>
                            {modalWorkday.note ? <div style={{ fontSize: '0.875rem', marginTop: 4 }}>{modalWorkday.note}</div> : null}
                            <div style={{ fontSize: '0.8125rem', marginTop: 4, color: '#7c3aed' }}>Unpaid time off — manage</div>
                          </button>
                        </li>
                      )}
                      {modalWorkday.kind === 'scheduled' && showModalScheduled && (
                        <li style={{ marginBottom: '0.5rem' }}>
                          <Link
                            to="/settings#settings-salary-workday"
                            onClick={() => setSelectedDayForModal(null)}
                            style={{
                              display: 'block',
                              padding: '0.5rem 0.75rem',
                              background: 'var(--bg-emerald-tint)',
                              color: 'var(--text-emerald-800)',
                              textDecoration: 'none',
                              borderRadius: 4,
                              border: '1px solid #a7f3d0',
                            }}
                          >
                            <div style={{ fontWeight: 600 }}>Workday ({modalWorkday.source})</div>
                            <div style={{ fontSize: '0.875rem', marginTop: 4 }}>
                              {modalWorkday.blocks.map((b) => b.label).join(' · ')}
                            </div>
                          </Link>
                        </li>
                      )}
                      {modalNcns ? (
                        <li style={{ marginBottom: '0.5rem' }}>
                          <div
                            style={{
                              display: 'block',
                              padding: '0.5rem 0.75rem',
                              background: 'var(--bg-orange-tint)',
                              color: 'var(--text-orange-800)',
                              borderRadius: 4,
                              border: '1px solid var(--border-orange)',
                            }}
                          >
                            <div style={{ fontWeight: 600 }}>No-call, no-show</div>
                            <div style={{ fontSize: '0.875rem', marginTop: 4 }}>
                              Logged {new Date(modalNcns.created_at).toLocaleString()}
                            </div>
                            {modalNcns.details?.trim() ? (
                              <div style={{ fontSize: '0.875rem', marginTop: 6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                {modalNcns.details}
                              </div>
                            ) : null}
                          </div>
                        </li>
                      ) : null}
                      {modalPlanned.length > 0 ? (
                        <li style={{ marginBottom: '0.5rem' }}>
                          <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                            Planned work
                          </div>
                          {renderPlannedWorkChips(modalPlanned, {
                            onChipClick: () => setSelectedDayForModal(null),
                          })}
                        </li>
                      ) : null}
                      {showRecordedTime && modalSessions.length > 0 ? (
                        <li style={{ marginBottom: '0.5rem' }}>
                          <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                            Clock sessions
                          </div>
                          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {modalSessions.map((s) => {
                              const nowMs = Date.now()
                              return (
                                <li
                                  key={s.id}
                                  style={{
                                    border: '1px solid var(--border)',
                                    borderRadius: 4,
                                    padding: '0.5rem 0.75rem',
                                    background: 'var(--bg-page)',
                                  }}
                                >
                                  <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{calendarSessionChipLabel(s, prefixMap)}</div>
                                  <div style={{ fontSize: '0.8125rem', color: 'var(--text-600)', marginTop: 4 }}>
                                    {formatSessionRangeCentral(s.clocked_in_at, s.clocked_out_at)}
                                    {' · '}
                                    {formatCalendarSessionDurationCompact(s, nowMs)}
                                  </div>
                                  {s.origin === 'salary_schedule' ? (
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>Scheduled</div>
                                  ) : null}
                                  <div
                                    style={{
                                      fontSize: '0.875rem',
                                      marginTop: 8,
                                      whiteSpace: 'pre-wrap',
                                      wordBreak: 'break-word',
                                      color: 'var(--text-700)',
                                    }}
                                  >
                                    {(s.notes ?? '').trim() || '—'}
                                  </div>
                                </li>
                              )
                            })}
                          </ul>
                        </li>
                      ) : null}
                      {showRecordedTime && modalRecordedVisible ? (
                        <li style={{ marginBottom: '0.5rem' }}>
                          <div
                            style={{
                              display: 'block',
                              padding: '0.5rem 0.75rem',
                              background: 'var(--bg-subtle)',
                              color: 'var(--text-700)',
                              borderRadius: 4,
                              border: '1px solid var(--border)',
                            }}
                            title={modalRecordedFmt.title}
                          >
                            <div style={{ fontWeight: 600 }}>Recorded time</div>
                            <div style={{ fontSize: '0.875rem', marginTop: 4 }}>{modalRecordedFmt.text}</div>
                          </div>
                        </li>
                      ) : null}
                      {modalSteps.map((step) => (
                        <li key={step.id} style={{ marginBottom: '0.5rem' }}>
                          <div
                            style={{
                              padding: '0.5rem 0.75rem',
                              background:
                                step.status === 'completed' || step.status === 'approved'
                                  ? 'var(--bg-green-tint)'
                                  : step.status === 'skipped'
                                    ? 'var(--bg-muted)'
                                    : step.status === 'rejected'
                                      ? 'var(--bg-red-tint)'
                                      : CALENDAR_DAY_HOVER_BG,
                              color: 'var(--text-strong)',
                              borderRadius: 4,
                              border: '1px solid var(--border)',
                            }}
                          >
                            <div style={{ fontWeight: 500 }}>{step.name}</div>
                            <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{step.project_name}</div>
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: 8, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewJobModal({
                                    projectId: step.project_id,
                                    stepId: step.id,
                                    dateKey: modalDayKey,
                                  })
                                }
                                style={{
                                  padding: '0.25rem 0.5rem',
                                  fontSize: '0.8125rem',
                                  background: 'var(--surface)',
                                  border: '1px solid var(--border-indigo-soft)',
                                  borderRadius: 4,
                                  cursor: 'pointer',
                                  color: 'var(--text-indigo-800)',
                                }}
                              >
                                Job preview
                              </button>
                              <Link
                                to={`/workflows/${step.project_id}`}
                                onClick={() => setSelectedDayForModal(null)}
                                style={{
                                  padding: '0.25rem 0.5rem',
                                  fontSize: '0.8125rem',
                                  background: 'var(--surface)',
                                  border: '1px solid var(--border)',
                                  borderRadius: 4,
                                  color: 'var(--text-link)',
                                  textDecoration: 'none',
                                  display: 'inline-block',
                                }}
                              >
                                Workflow
                              </Link>
                            </div>
                          </div>
                        </li>
                      ))}
                      {modalBids.map((bid) => {
                        const status = getBidSubmissionStatus(bid)
                        return (
                        <li key={bid.id} style={{ marginBottom: '0.5rem' }}>
                          <Link
                            to={`/bids?bidId=${bid.id}&tab=submission-followup`}
                            onClick={() => setSelectedDayForModal(null)}
                            style={{
                              display: 'block',
                              padding: '0.5rem 0.75rem',
                              background: 'var(--bg-amber-100)',
                              color: 'var(--text-amber-800)',
                              textDecoration: 'none',
                              borderRadius: 4,
                              border: '1px solid var(--border-amber-soft)',
                            }}
                          >
                            <div style={{ fontWeight: 500 }}>Bid due: {bid.project_name}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem', color: 'var(--text-amber-700)' }}>
                              {bid.service_type_name ? <span>{bid.service_type_name}</span> : <span />}
                              <span style={{ fontStyle: 'italic', color: getBidSubmissionStatusColor(status) }}>[{status}]</span>
                            </div>
                          </Link>
                        </li>
                      )})}
                      {modalCallbacks.map((cb) => (
                        <li key={cb.id} style={{ marginBottom: '0.5rem' }}>
                          <Link
                            to={`/prospects?tab=follow-up&prospect_id=${cb.prospect_id}`}
                            onClick={() => setSelectedDayForModal(null)}
                            style={{
                              display: 'block',
                              padding: '0.5rem 0.75rem',
                              background: 'var(--bg-indigo-100)',
                              color: 'var(--text-indigo-800)',
                              textDecoration: 'none',
                              borderRadius: 4,
                              border: '1px solid var(--border-indigo-soft)',
                            }}
                          >
                            <div style={{ fontWeight: 500 }}>{cb.title ?? 'Prospect callback'}</div>
                            <div style={{ fontSize: '0.875rem' }}>Prospect — Follow Up</div>
                          </Link>
                        </li>
                      ))}
                      {modalBidFollowups.map((f) => (
                        <li key={`bf-${f.bidId}`} style={{ marginBottom: '0.5rem' }}>
                          <Link
                            to="/bids?tab=call-queue"
                            onClick={() => setSelectedDayForModal(null)}
                            style={{
                              display: 'block',
                              padding: '0.5rem 0.75rem',
                              background: 'var(--bg-blue-tint)',
                              color: 'var(--text-blue-800)',
                              textDecoration: 'none',
                              borderRadius: 4,
                              border: '1px solid var(--border-blue)',
                            }}
                          >
                            <div style={{ fontWeight: 500 }}>{'☎'} {f.title}</div>
                            <div style={{ fontSize: '0.875rem', color: 'var(--text-blue-700)' }}>Bid follow-up — the day you said you would call</div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )
          })()}

          <section style={{ marginTop: '2rem' }}>
            <h2 style={{ margin: '0 0 0.75rem 0', fontSize: '1.125rem' }}>Upcoming</h2>
            {(() => {
              const upcomingItems = buildUpcomingList()
              return upcomingItems.length === 0 ? (
                <EmptyState compact {...CALENDAR_UPCOMING_EMPTY} />
              ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {upcomingItems.map((item) => (
                  <li
                    key={
                      item.type === 'step'
                        ? `s-${item.step.id}`
                        : item.type === 'bid'
                          ? `b-${item.bid.id}`
                          : item.type === 'callback'
                            ? `c-${item.callback.id}`
                            : item.type === 'bid_followup'
                              ? `bf-${item.followup.bidId}`
                            : item.type === 'time_off'
                              ? `timeoff-${item.timeOff.id}`
                              : `ov-${item.workDate}`
                    }
                    style={{ marginBottom: '0.5rem' }}
                  >
                    {item.type === 'step' && item.step ? (
                      <Link
                        to={`/workflows/${item.step.project_id}`}
                        style={{
                          ...upcomingRow.row,
                          padding: '0.5rem 0.75rem',
                          background: item.step.status === 'completed' || item.step.status === 'approved' ? 'var(--bg-green-tint)' : item.step.status === 'skipped' ? 'var(--bg-muted)' : item.step.status === 'rejected' ? 'var(--bg-red-tint)' : CALENDAR_DAY_HOVER_BG,
                          color: 'var(--text-strong)',
                          textDecoration: 'none',
                          borderRadius: 4,
                          border: '1px solid var(--border)',
                        }}
                      >
                        <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)', ...upcomingRow.date }}>
                          {formatUpcomingDate(item.dateKey)}
                        </span>
                        <span style={{ fontWeight: 500 }}>{item.step.name}</span>
                        <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>— {item.step.project_name}</span>
                      </Link>
                    ) : item.type === 'bid' && item.bid ? (
                      <Link
                        to={`/bids?bidId=${item.bid.id}&tab=submission-followup`}
                        style={{
                          ...upcomingRow.row,
                          padding: '0.5rem 0.75rem',
                          background: 'var(--bg-amber-100)',
                          color: 'var(--text-amber-800)',
                          textDecoration: 'none',
                          borderRadius: 4,
                          border: '1px solid var(--border-amber-soft)',
                        }}
                      >
                        <span style={{ fontSize: '0.875rem', color: 'var(--text-amber-700)', ...upcomingRow.date }}>
                          {formatUpcomingDate(item.dateKey)}
                        </span>
                        <span style={{ fontWeight: 500 }}>Bid due: {item.bid.project_name}</span>
                        {item.bid.service_type_name && (
                          <span style={{ fontSize: '0.875rem', color: 'var(--text-amber-700)' }}>({item.bid.service_type_name})</span>
                        )}
                        <span style={{ fontSize: '0.875rem', fontStyle: 'italic', ...upcomingRow.status, color: getBidSubmissionStatusColor(getBidSubmissionStatus(item.bid)) }}>
                          [{getBidSubmissionStatus(item.bid)}]
                        </span>
                      </Link>
                    ) : item.type === 'callback' && item.callback ? (
                      <Link
                        to={`/prospects?tab=follow-up&prospect_id=${item.callback.prospect_id}`}
                        style={{
                          ...upcomingRow.row,
                          padding: '0.5rem 0.75rem',
                          background: 'var(--bg-indigo-100)',
                          color: 'var(--text-indigo-800)',
                          textDecoration: 'none',
                          borderRadius: 4,
                          border: '1px solid var(--border-indigo-soft)',
                        }}
                      >
                        <span style={{ fontSize: '0.875rem', color: '#4f46e5', ...upcomingRow.date }}>
                          {formatUpcomingDate(item.dateKey)}
                        </span>
                        <span style={{ fontWeight: 500 }}>{item.callback.title ?? 'Prospect callback'}</span>
                        <span style={{ fontSize: '0.875rem', color: '#4f46e5' }}>— Follow Up</span>
                      </Link>
                    ) : item.type === 'bid_followup' ? (
                      <Link
                        to="/bids?tab=call-queue"
                        style={{
                          ...upcomingRow.row,
                          padding: '0.5rem 0.75rem',
                          background: 'var(--bg-blue-tint)',
                          color: 'var(--text-blue-800)',
                          textDecoration: 'none',
                          borderRadius: 4,
                          border: '1px solid var(--border-blue)',
                        }}
                      >
                        <span style={{ fontSize: '0.875rem', color: 'var(--text-blue-700)', ...upcomingRow.date }}>
                          {formatUpcomingDate(item.dateKey)}
                        </span>
                        <span style={{ fontWeight: 500 }}>{'☎'} {item.followup.title}</span>
                        <span style={{ fontSize: '0.875rem', color: 'var(--text-blue-700)' }}>— Bid follow-up</span>
                      </Link>
                    ) : item.type === 'time_off' ? (
                      // Opens the Personal Time Off modal in place, like the grid chip (v2.3840) —
                      // `/settings#settings-time-off` only lands on the Account tab since v2.1544.
                      <button
                        type="button"
                        onClick={() => setPersonalTimeOffOpen(true)}
                        style={{
                          ...upcomingRow.row,
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          background: '#f3e8ff',
                          color: '#6b21a8',
                          font: 'inherit',
                          textAlign: 'left',
                          cursor: 'pointer',
                          borderRadius: 4,
                          border: '1px solid #e9d5ff',
                        }}
                      >
                        <span style={{ fontSize: '0.875rem', color: '#7c3aed', ...upcomingRow.date }}>
                          {formatUpcomingDate(item.timeOff.start_date)} – {formatUpcomingDate(item.timeOff.end_date)}
                        </span>
                        <span style={{ fontWeight: 500 }}>
                          {timeOffKindLabel(item.timeOff.kind)}
                          {item.timeOff.note ? ` — ${item.timeOff.note}` : ''}
                        </span>
                      </button>
                    ) : item.type === 'salary_override' ? (
                      <Link
                        to="/settings#settings-salary-workday"
                        style={{
                          ...upcomingRow.row,
                          padding: '0.5rem 0.75rem',
                          background: 'var(--bg-emerald-tint)',
                          color: 'var(--text-emerald-800)',
                          textDecoration: 'none',
                          borderRadius: 4,
                          border: '1px solid #a7f3d0',
                        }}
                      >
                        <span style={{ fontSize: '0.875rem', color: '#047857', ...upcomingRow.date }}>
                          {formatUpcomingDate(item.workDate)}
                        </span>
                        <span style={{ fontWeight: 500 }}>Custom workday schedule</span>
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
              )
            })()}
          </section>
        </>
      )}
      {previewJobModal ? (
        <PreviewJobModal
          open
          onClose={() => setPreviewJobModal(null)}
          projectId={previewJobModal.projectId}
          stepId={previewJobModal.stepId}
          contextDateKey={previewJobModal.dateKey}
          steps={steps}
          authUserId={authUser?.id}
          showJobsDeepLink={!isSubcontractorLikeRole(authRole)}
        />
      ) : null}
      {authUser?.id ? (
        <PersonalTimeOffModal
          open={personalTimeOffOpen}
          userId={authUser.id}
          onClose={() => setPersonalTimeOffOpen(false)}
        />
      ) : null}
    </div>
  )
}
