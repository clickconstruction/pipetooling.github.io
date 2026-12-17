import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useIsMobile } from '../../hooks/useIsMobile'
import { PAYROLL_TITLE_UNDRAWN, payrollHeaderPlace } from './payrollHeaderLine'
import { Link, useNavigate } from 'react-router-dom'
import { salariedFlatDayHours, salariedWeekOf } from '../../lib/salariedEffectiveHours'
import { USERS_TAB_PAY_LENS_PATH } from '../../lib/people/usersTabLens'
import { EMPTY_HOURS_ROSTER_MESSAGE } from '../../lib/people/hoursGridRoster'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { formatCurrency } from '../../lib/format'
import { loadUpcomingClockSessions } from '../../lib/upcomingPayrollSessions'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { payStubPaymentDeleteAsk } from '../../lib/pay/payStubPaymentDeleteAsk'
import type { PayConfigRow } from '../../types/peoplePayConfig'
import type { UserRow } from '../../hooks/usePeopleRoster'
import {
  localYmdFromDate,
  remainingPayStubBalance,
  sumPayStubPaymentAmounts,
  type PayStubPaymentRow,
} from '../../lib/payStubPayments'
import {
  stubNetPay,
  sumPayStubAdditionalAmounts,
  sumPayStubDeductionAmounts,
  type PayStubAdditionalLineRow,
  type PayStubDeductionRow,
} from '../../lib/payStubDeductions'
import {
  buildDayRateSplitsForPeriod,
  shouldUseDualRate,
  type DayRateSplit,
  type RateSplitSessionRow,
} from '../../lib/officeJobRateSplit'
import { fetchOverheadOfficeJobLedgerIdFromAppSettings } from '../../lib/overheadOfficeJobSettings'
import { localCalendarDayKey, ymdAddDays } from '../../utils/dateUtils'
import {
  buildUpcomingPayrollSummary,
  payWeekStartYmd,
  upcomingPayrollFetchStartYmd,
  type UpcomingClockSessionRow,
  type UpcomingPayrollLine,
} from '../../lib/upcomingPayrollSummary'
import {
  filterStubsByPaidSegment,
  hiddenBySegment,
  paidSegmentCounts,
  type PaidSegment,
} from '../../lib/people/ledgerPaidSegments'
import { AmountSmallCents } from '../AmountSmallCents'
import { draftPayrollPressWords } from '../../lib/people/payWeekLinks'
import { UpcomingWeekSessionsModal } from './UpcomingWeekSessionsModal'
import { UpcomingPayrollModal } from './UpcomingPayrollModal'
import { bandsByStartIndex, buildPayRunWeekBands } from '../../lib/payRunWeekBands'
import { CashAppReconcileModal } from './CashAppReconcileModal'
import { PayStubAdditionalModal } from '../pay/PayStubAdditionalModal'
import { PayStubLessModal } from '../pay/PayStubLessModal'
import { PayStubDeleteIcon } from '../pay/PayStubDeleteIcon'
import { PayStubPaidNoteIcon } from '../pay/PayStubPaidNoteIcon'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { EmptyState } from '../EmptyState'
import { searchEmptyWords } from '../../lib/people/peopleEmptyWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import type { PayStubRow } from '../../lib/pay/payStubsData'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { ledgerPayPeriodShortLabel, payWeekNumberWord } from '../../lib/pay/payPeriodShortLabel'
import { PAY_RUN_STATE_WORDS, payRunReportFigures, type PayRunReportFigures } from '../../lib/pay/payRunReport'
import { PAY_RUN_WORDS } from '../../lib/pay/payRunPressWords'
import { PayRunPhoneHeader } from './PayRunPhoneHeader'
import { PayRunPhoneList } from './PayRunPhoneList'
import { PayRunReportSheet } from './PayRunReportSheet'

/** Compact "7/2" (local month/day, no year) for the ledger's Created / Last Paid cells; full date stays in the title tooltip. */
function shortMonthDay(timestamp: string): string {
  const d = new Date(timestamp)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/**
 * Pay-stub row shape. Defined here (and imported by the parent `People.tsx`)
 * so the ledger tab and the still-parent-owned pay-stub data layer share one
 * type. Mirrors the `pay_stubs` table columns selected by `loadPayStubs`.
 * The type itself lives in `src/lib/pay/payStubsData.ts`, beside the read that loads the rows (punch list #434).
 */
export type { PayStubRow }

/** Pay History overlays: base layer; nested dialogs must be higher. */
const Z_PEOPLE_PAY_MODAL = 1100

/** Lives in `src/lib/pay/payPeriodShortLabel.ts` (punch list #516); exported again here for the views that read it from this file. */
export { ledgerPayPeriodShortLabel }

export type PeoplePayStubsTabProps = {
  payStubs: PayStubRow[]
  payStubPaymentsByStubId: Record<string, PayStubPaymentRow[]>
  payStubDeductionsByStubId: Record<string, PayStubDeductionRow[]>
  payStubAdditionalByStubId: Record<string, PayStubAdditionalLineRow[]>
  payConfig: Record<string, PayConfigRow>
  users: UserRow[]
  authUser: User | null
  canDeletePayReports: boolean
  error: string | null
  onError: (msg: string | null) => void
  /** Reload the shared pay-stub data layer (owned by the parent). */
  loadPayStubs: () => Promise<unknown>
  /** Load pay config (parent-owned); called on mount alongside loadPayStubs. */
  loadPayConfig: () => Promise<void>
  /** Open the parent-owned print/preview window for a stub. */
  onPrintStub: (stub: PayStubRow) => void
  /** Ledger Actions → View: open the stub in the in-app viewer modal (with its own Print). */
  onViewStub: (stub: PayStubRow) => void
  /** Open the parent-owned Record-payment (mark-paid) modal. */
  onRecordPayment: (stub: PayStubRow) => void
  markingPayStubId: string | null
  /** Open the parent-owned delete-confirm modal. */
  onRequestDeleteStub: (stub: PayStubRow) => void
  deletingPayStubId: string | null
  /** Open the shared My-Time day editor (parent-owned, shared with Hours). */
  onOpenMyTimeForDay: (args: {
    dateStr: string
    subjectUserId: string
    subjectDisplayName: string
    /** Upcoming-payroll drilldown: widen the editor's save fence to this pay week (older weeks stay saveable). */
    saveableRange?: { start: string; end: string }
  }) => void
  /** Bumped by the parent after a My-Time save so the upcoming-payroll data refetches. */
  upcomingRefreshTick: number
  /**
   * The place beside the Payroll view's switch (punch list #470). Handed in for a dev and the controller, who have
   * the switch: the open count and the presses are drawn there, on the switch's own line. Left out for everyone
   * else, who have no switch, and the tab draws its title and header as it always did.
   */
  headerSlot?: HTMLElement | null
  /** Open the parent-owned Pay setup window (wages/salary setup — moved here from the Hours tab, v2.1257). */
  /** Open the parent-owned Payroll Forecast modal. */
  onOpenForecast: () => void
  forecastDisabled: boolean
  /** Open the parent-owned Draft Payroll modal (seeds the prior-week period). */
  onOpenDraftPayroll: () => void
  draftPayrollDisabled: boolean
}

export default function PeoplePayStubsTab({
  payStubs,
  payStubPaymentsByStubId,
  payStubDeductionsByStubId,
  payStubAdditionalByStubId,
  payConfig,
  users,
  authUser,
  canDeletePayReports,
  error,
  onError,
  loadPayStubs,
  loadPayConfig,
  onPrintStub,
  onViewStub,
  onRecordPayment,
  markingPayStubId,
  onRequestDeleteStub,
  deletingPayStubId,
  onOpenMyTimeForDay,
  upcomingRefreshTick,
  onOpenForecast,
  forecastDisabled,
  onOpenDraftPayroll,
  draftPayrollDisabled,
  headerSlot,
}: PeoplePayStubsTabProps) {
  // Finding 845: a payment's Delete stood 19 px at every width. On a phone it stands a fingertip tall. A desk takes none.
  const narrow640 = useNarrowViewport640()
  /** True when the header stands on the switch's line: the title is the switch's lit part, and nothing sits over the count. */
  const headerInLine = headerSlot !== undefined
  /** The header's row: on the switch's line when the page hands in the place, where it always stood otherwise. */
  const payrollHeaderRow = (row: ReactNode) => payrollHeaderPlace(headerSlot, row, row)
  const isMobile = useIsMobile()
  /**
   * A press of the header. On the switch's line at a desk it is the switch's own height, so the count and the
   * presses fit beside the switch in one line. On a phone, and where the tab draws its own header, it is as tall
   * as it always was.
   */
  const headerShort = headerInLine && !isMobile
  const headerPress: CSSProperties = headerShort ? { padding: '0.25rem 0.7rem', fontSize: '0.8125rem', lineHeight: 1.4, minHeight: 28, boxSizing: 'border-box' } : { padding: '0.5rem 1rem', fontSize: '0.9375rem' }
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const navigate = useNavigate()
  /** The report whose sheet is open on a phone, by id, so the sheet reads the new figures after a payment. A deleted report closes it. */
  const [sheetStubId, setSheetStubId] = useState<string | null>(null)

  const [payStubsLoading, setPayStubsLoading] = useState(false)
  const [payStubLessModalStub, setPayStubLessModalStub] = useState<PayStubRow | null>(null)
  const [payStubAdditionalModalStub, setPayStubAdditionalModalStub] = useState<PayStubRow | null>(null)
  const [payStubNoteDetail, setPayStubNoteDetail] = useState<PayStubRow | null>(null)
  const [deletingPayStubPaymentId, setDeletingPayStubPaymentId] = useState<string | null>(null)
  // ?payrollSearch=<name> pre-fills the ledger search (Dashboard AP modal's
  // payroll deep links, v2.1596). Read once on mount — no router subscription.
  const [ledgerPersonSearch, setLedgerPersonSearch] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('payrollSearch') ?? ''
    } catch {
      return ''
    }
  })
  const [showWeekNumber, setShowWeekNumber] = useState(false)
  const [payStubCalendarPerson, setPayStubCalendarPerson] = useState<string | null>(null)
  const [payStubCalendarYear, setPayStubCalendarYear] = useState(() => new Date().getFullYear())
  const [payStubCalendarData, setPayStubCalendarData] = useState<{ earnedByDate: Record<string, number>; paidByDate: Record<string, number> } | null>(null)
  const [payStubCalendarLoading, setPayStubCalendarLoading] = useState(false)

  const payStubAdditionalSubjectUserId = useMemo(() => {
    if (!payStubAdditionalModalStub) return null
    const n = payStubAdditionalModalStub.person_name.trim()
    const u = users.find((x) => (x.name ?? '').trim() === n)
    return u?.id ?? null
  }, [payStubAdditionalModalStub, users])
  const payStubAdditionalBaseHourlyWage = useMemo(() => {
    if (!payStubAdditionalModalStub) return 0
    return Number(payConfig[payStubAdditionalModalStub.person_name]?.hourly_wage ?? 0)
  }, [payStubAdditionalModalStub, payConfig])

  const ledgerFilteredPayStubs = useMemo(() => {
    const q = ledgerPersonSearch.trim().toLowerCase()
    if (!q) return payStubs
    return payStubs.filter((s) => s.person_name.toLowerCase().includes(q))
  }, [payStubs, ledgerPersonSearch])

  // Paid-status segments (v2.2238, replacing the v2.1795 "Hide paid" button): the table
  // defaults to Open (unpaid + partial); Paid and All are one click away, and a line under
  // the table names how many rows the current segment hides — so paid history is never
  // silently missing. Same net/paid math as the rows and the open-balance summary.
  const [paidSegment, setPaidSegment] = useState<PaidSegment>('open')
  // Local calendar day for the Payment Delay column's days-outstanding math.
  const todayYmd = localYmdFromDate(new Date())
  /** Every report's figures, once: the table, the phone's rows, its sheet and the header's count all read these (punch list #516). */
  const figuresById = useMemo(() => {
    const byId = new Map<string, PayRunReportFigures>()
    for (const stub of payStubs) {
      byId.set(
        stub.id,
        payRunReportFigures({
          report: stub,
          payments: payStubPaymentsByStubId[stub.id],
          deductions: payStubDeductionsByStubId[stub.id],
          additional: payStubAdditionalByStubId[stub.id],
          todayYmd,
        }),
      )
    }
    return byId
  }, [payStubs, payStubPaymentsByStubId, payStubDeductionsByStubId, payStubAdditionalByStubId, todayYmd])
  const ledgerPaidStubIds = useMemo(
    () => new Set(ledgerFilteredPayStubs.filter((s) => figuresById.get(s.id)?.state === 'paid').map((s) => s.id)),
    [ledgerFilteredPayStubs, figuresById],
  )
  const ledgerSegmentCounts = useMemo(
    () => paidSegmentCounts(ledgerFilteredPayStubs, ledgerPaidStubIds),
    [ledgerFilteredPayStubs, ledgerPaidStubIds],
  )
  const ledgerVisiblePayStubs = useMemo(
    () => filterStubsByPaidSegment(ledgerFilteredPayStubs, ledgerPaidStubIds, paidSegment),
    [paidSegment, ledgerFilteredPayStubs, ledgerPaidStubIds],
  )
  const ledgerHiddenBySegment = hiddenBySegment(ledgerSegmentCounts, paidSegment)

  // Week bands (v2.3318): a tinted row opens every run of consecutive same-period rows, carrying
  // the run's subtotal. Rows keep their created order — the band only marks where the week changes.
  const ledgerWeekBands = useMemo(
    () => bandsByStartIndex(buildPayRunWeekBands(ledgerVisiblePayStubs, ledgerPaidStubIds)),
    [ledgerVisiblePayStubs, ledgerPaidStubIds],
  )

  // "Upcoming payroll": clock sessions (approved + pending; rejected/revoked excluded) since the
  // earliest week any person could still owe a pay report for. null = not loaded yet.
  const [upcomingSessions, setUpcomingSessions] = useState<UpcomingClockSessionRow[] | null>(null)
  const [upcomingModalOpen, setUpcomingModalOpen] = useState(false)
  /** Cash App reconcile (v2.3323): import the activity export and match sends to recorded payments. */
  const [cashAppOpen, setCashAppOpen] = useState(false)
  /** Every report with what it can still take — the Record action's pick list (v2.3327). */
  const cashAppOpenReports = useMemo(
    () =>
      payStubs.map((stub) => ({
        id: stub.id,
        personName: stub.person_name.trim(),
        periodStart: stub.period_start,
        periodEnd: stub.period_end,
        remaining: figuresById.get(stub.id)?.remaining ?? 0,
      })),
    [payStubs, figuresById],
  )
  /** Person-week whose per-day drilldown modal is open (nested above the Upcoming payroll modal). */
  const [upcomingWeekDetail, setUpcomingWeekDetail] = useState<UpcomingPayrollLine | null>(null)
  /** Bumped after an approve/reject inside the week drilldown so the upcoming data refetches. */
  const [upcomingLocalTick, setUpcomingLocalTick] = useState(0)

  useBodyScrollLock(upcomingModalOpen)

  // Roster mapping + per-person stub inputs for the upcoming summary (payroll is person_name-keyed,
  // clock_sessions is user_id-keyed — same trimmed-name match used elsewhere).
  const upcomingInputs = useMemo(() => {
    const userIdByPersonName: Record<string, string> = {}
    for (const u of users) {
      const n = (u.name ?? '').trim()
      if (n && !userIdByPersonName[n]) userIdByPersonName[n] = u.id
    }
    const personNames = Object.keys(payConfig).filter((n) => userIdByPersonName[n])
    const hourlyWageByPersonName: Record<string, number> = {}
    for (const n of personNames) hourlyWageByPersonName[n] = Number(payConfig[n]?.hourly_wage ?? 0)
    const stubsByPerson: Record<string, Array<{ period_start: string; period_end: string }>> = {}
    const lastStubEndByPerson: Record<string, string> = {}
    for (const s of payStubs) {
      const n = s.person_name.trim()
      ;(stubsByPerson[n] ??= []).push({ period_start: s.period_start, period_end: s.period_end })
      const prev = lastStubEndByPerson[n]
      if (!prev || s.period_end > prev) lastStubEndByPerson[n] = s.period_end
    }
    return { userIdByPersonName, personNames, hourlyWageByPersonName, stubsByPerson, lastStubEndByPerson }
  }, [users, payConfig, payStubs])

  useEffect(() => {
    const { personNames, userIdByPersonName, lastStubEndByPerson } = upcomingInputs
    if (personNames.length === 0) {
      setUpcomingSessions([])
      return
    }
    const fetchStart = upcomingPayrollFetchStartYmd({
      personNames,
      lastStubEndByPerson,
      todayYmd,
    })
    const rosterIds = personNames.map((n) => userIdByPersonName[n]).filter((id): id is string => Boolean(id))
    let cancelled = false
    void (async () => {
      try {
        // Paged (v2.2759): the roster window is past PostgREST's 1,000-row cap.
        const data = await loadUpcomingClockSessions(supabase, rosterIds, fetchStart)
        if (!cancelled) setUpcomingSessions(data)
      } catch {
        // Header stays on the open-balance segment only; the table itself is unaffected.
        if (!cancelled) setUpcomingSessions([])
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- todayYmd is a render-derived day string
  }, [upcomingInputs, upcomingRefreshTick, upcomingLocalTick])

  const upcomingSummary = useMemo(() => {
    if (!upcomingSessions) return null
    const q = ledgerPersonSearch.trim().toLowerCase()
    const personNames = q
      ? upcomingInputs.personNames.filter((n) => n.toLowerCase().includes(q))
      : upcomingInputs.personNames
    return buildUpcomingPayrollSummary({
      personNames,
      userIdByPersonName: upcomingInputs.userIdByPersonName,
      hourlyWageByPersonName: upcomingInputs.hourlyWageByPersonName,
      stubsByPerson: upcomingInputs.stubsByPerson,
      sessions: upcomingSessions,
      todayYmd,
      nowMs: Date.now(),
    })
  }, [upcomingSessions, upcomingInputs, ledgerPersonSearch, todayYmd])

  const ledgerOpenBalanceSummary = useMemo(() => {
    let openCount = 0
    let totalRemaining = 0
    for (const stub of ledgerFilteredPayStubs) {
      const f = figuresById.get(stub.id)
      if (!f) continue
      if (f.state !== 'paid') openCount += 1
      totalRemaining += f.remaining
    }
    return { openCount, totalRemaining: Math.round(totalRemaining * 100) / 100 }
  }, [ledgerFilteredPayStubs, figuresById])

  // On mount (the tab only renders when active + canAccessPay), prime the
  // pay-config + pay-stub data layers. Verbatim from the parent's
  // `activeTab === 'pay_stubs'` load effect, with the tab guard dropped.
  useEffect(() => {
    const t = setTimeout(() => {
      setPayStubsLoading(true)
      Promise.all([loadPayConfig(), loadPayStubs()]).finally(() => setPayStubsLoading(false))
    }, 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (payStubCalendarPerson) {
      loadPayStubCalendarData(payStubCalendarPerson, payStubCalendarYear)
    } else {
      setPayStubCalendarData(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payStubCalendarPerson, payStubCalendarYear])

  function openPayStubNoteDetail(stub: PayStubRow) {
    setPayStubNoteDetail(stub)
  }

  function closePayStubNoteDetail() {
    setPayStubNoteDetail(null)
  }

  /**
   * A payment's Delete asks first (punch list #481, finding 807). The window names the amount, the person and the
   * week, and nothing is deleted until **Delete payment** is pressed.
   */
  async function askDeletePayStubPayment(stub: PayStubRow, payment: PayStubPaymentRow) {
    const ask = payStubPaymentDeleteAsk({
      amount: Number(payment.amount),
      paidAt: payment.paid_at,
      personName: stub.person_name,
      periodStart: stub.period_start,
      periodEnd: stub.period_end,
    })
    if (!(await confirmDialog(ask))) return
    await deletePayStubPayment(payment.id)
  }

  async function copyBalance(amount: number) {
    if (!navigator.clipboard?.writeText) {
      showToast('Clipboard not available.', 'warning')
      return
    }
    try {
      await navigator.clipboard.writeText(formatCurrency(amount))
      showToast('Balance copied.', 'success')
    } catch {
      showToast('Could not copy balance.', 'error')
    }
  }

  async function deletePayStubPayment(paymentId: string) {
    setDeletingPayStubPaymentId(paymentId)
    onError(null)
    try {
      await withSupabaseRetry(
        async () => await supabase.from('pay_stub_payments').delete().eq('id', paymentId),
        'delete pay report payment',
      )
      await loadPayStubs()
    } catch (e) {
      onError(formatErrorMessage(e, 'Failed to delete payment'))
    }
    setDeletingPayStubPaymentId(null)
  }

  async function loadPayStubCalendarData(personName: string, year: number) {
    const start = `${year}-01-01`
    const end = `${year}-12-31`
    setPayStubCalendarLoading(true)
    setPayStubCalendarData(null)
    const [hoursRes, paidRes] = await Promise.all([
      supabase.from('people_hours').select('work_date, hours').eq('person_name', personName).gte('work_date', start).lte('work_date', end),
      supabase.from('pay_stub_days').select('work_date, paid_amount').eq('person_name', personName).gte('work_date', start).lte('work_date', end),
    ])
    if (hoursRes.error || paidRes.error) {
      setPayStubCalendarLoading(false)
      onError(hoursRes.error?.message ?? paidRes.error?.message ?? 'Failed to load calendar data')
      return
    }
    const cfg = payConfig[personName]
    const wage = cfg?.hourly_wage ?? 0
    const isSalary = cfg?.is_salary ?? false
    const officeWage = cfg?.office_hourly_wage ?? null
    const hoursMap = new Map<string, number>()
    for (const r of (hoursRes.data ?? []) as { work_date: string; hours: number }[]) {
      hoursMap.set(r.work_date, r.hours)
    }
    const paidMap = new Map<string, number>()
    for (const r of (paidRes.data ?? []) as { work_date: string; paid_amount: number }[]) {
      paidMap.set(r.work_date, (paidMap.get(r.work_date) ?? 0) + r.paid_amount)
    }
    // Ordered day keys across the year (en-CA = YYYY-MM-DD, matching work_date).
    const dayKeys: string[] = []
    {
      const d0 = new Date(start + 'T12:00:00')
      const endD0 = new Date(end + 'T12:00:00')
      while (d0 <= endD0) {
        dayKeys.push(localCalendarDayKey(d0))
        d0.setDate(d0.getDate() + 1)
      }
    }
    // Dual rate (opt-in, hourly only): split each day's hours by office/field from approved
    // clock sessions so the preview's "earned" matches the generated stub's gross.
    let splitByDate: Map<string, DayRateSplit> | null = null
    if (shouldUseDualRate(cfg) && officeWage != null) {
      const matches = users.filter((u) => (u.name ?? '').trim() === personName.trim())
      const uid = matches.length === 1 ? matches[0]!.id : null
      if (uid) {
        const officeJobId = await fetchOverheadOfficeJobLedgerIdFromAppSettings()
        const sessRes = await supabase
          .from('clock_sessions')
          .select('work_date, job_ledger_id, bid_id, clocked_in_at, clocked_out_at, approved_at, rejected_at, revoked_at')
          .eq('user_id', uid)
          .gte('work_date', start)
          .lte('work_date', end)
          .is('rejected_at', null)
          .is('revoked_at', null)
          .not('approved_at', 'is', null)
        const sessions = (sessRes.data ?? []) as RateSplitSessionRow[]
        splitByDate = buildDayRateSplitsForPeriod({
          daysInRange: dayKeys,
          hoursByDate: hoursMap,
          sessions,
          officeJobLedgerId: officeJobId,
          officeWage,
          jobWage: wage,
        })
      }
    }
    setPayStubCalendarLoading(false)
    const earnedByDate: Record<string, number> = {}
    const paidByDate: Record<string, number> = {}
    for (const key of dayKeys) {
      if (isSalary) {
        earnedByDate[key] = salariedFlatDayHours(key, salariedWeekOf(cfg)) * wage
      } else if (splitByDate) {
        earnedByDate[key] = splitByDate.get(key)?.paidAmount ?? 0
      } else {
        earnedByDate[key] = (hoursMap.get(key) ?? 0) * wage
      }
      paidByDate[key] = paidMap.get(key) ?? 0
    }
    setPayStubCalendarData({ earnedByDate, paidByDate })
  }

  const sheetStub = sheetStubId === null ? null : (payStubs.find((s) => s.id === sheetStubId) ?? null)
  const sheetFigures = sheetStub ? figuresById.get(sheetStub.id) : undefined

  return (
    <>
      <div>
        {payStubsLoading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
        ) : (
          <>
            {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p>}
            <section>
              <div style={{ marginBottom: '0.75rem' }}>
                {headerInLine ? <h2 className="sr-only" style={PAYROLL_TITLE_UNDRAWN}>Pay run</h2> : null}
                {isMobile && !headerInLine ? <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.125rem' }}>Pay run</h2> : null}
                {isMobile ? (
                  <PayRunPhoneHeader
                    openCount={ledgerOpenBalanceSummary.openCount}
                    openAmount={ledgerOpenBalanceSummary.totalRemaining}
                    hasReports={ledgerFilteredPayStubs.length > 0}
                    upcoming={upcomingSummary && upcomingSummary.personWeekCount > 0 ? { count: upcomingSummary.personWeekCount, amount: upcomingSummary.estimatedGrossDollars } : null}
                    onUpcoming={() => setUpcomingModalOpen(true)}
                    segment={paidSegment}
                    counts={ledgerSegmentCounts}
                    onSegment={setPaidSegment}
                    search={ledgerPersonSearch}
                    onSearch={setLedgerPersonSearch}
                    onDraftPayroll={onOpenDraftPayroll}
                    draftPayrollDeadWhy={draftPayrollDisabled ? EMPTY_HOURS_ROSTER_MESSAGE : null}
                    forecastDisabled={forecastDisabled}
                    onMore={(key) => {
                      if (key === 'forecast') onOpenForecast()
                      else if (key === 'cashApp') setCashAppOpen(true)
                      else navigate(USERS_TAB_PAY_LENS_PATH)
                    }}
                  />
                ) : (<>
                {payrollHeaderRow(
                <div
                  data-pay-run-header
                  style={
                    headerInLine
                      ? { display: 'contents' }
                      : { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }
                  }
                >
                  <div style={{ flex: headerInLine ? '0 1 auto' : '1 1 12rem', minWidth: 0 }}>
                    {headerInLine ? null : <h2 style={{ margin: 0, fontSize: '1.125rem' }}>Pay run</h2>}
                    {payStubs.length > 0 && ledgerFilteredPayStubs.length > 0 ? (
                      <p style={{ margin: headerInLine ? 0 : '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }} aria-live="polite">
                        {ledgerOpenBalanceSummary.openCount > 0 ? (
                          <>
                            {ledgerOpenBalanceSummary.openCount} open · <AmountSmallCents value={ledgerOpenBalanceSummary.totalRemaining} /> remaining
                          </>
                        ) : (
                          'All paid'
                        )}
                        {upcomingSummary && upcomingSummary.personWeekCount > 0 ? (
                          <>
                            <span style={{ color: 'var(--text-faint)' }}>{' | '}</span>
                            <button
                              type="button"
                              onClick={() => setUpcomingModalOpen(true)}
                              title="Weeks with clocked time (including pending approval) but no pay report yet — estimated hours × wage. Click for the full list."
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                margin: 0,
                                font: 'inherit',
                                color: 'var(--text-amber-700)',
                                textDecoration: 'underline dotted',
                                textUnderlineOffset: '2px',
                                cursor: 'pointer',
                              }}
                            >
                              {PAY_RUN_WORDS.noReport}: {upcomingSummary.personWeekCount}, about <AmountSmallCents value={upcomingSummary.estimatedGrossDollars} />
                            </button>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                  {/* Right-side action cluster: Forecast (planning tool)
                      sits immediately left of Draft Payroll so the two
                      flows are visually paired. Forecast is dev/admin
                      territory — it doesn't write anything, just lets
                      you plan how to allocate incoming cash across
                      unpaid balances when the well is running dry. */}
                  <div
                    data-pay-run-presses
                    style={
                      headerInLine
                        ? { display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginLeft: 'auto', minWidth: 0 }
                        : { display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }
                    }
                  >
                    <div
                      role="group"
                      aria-label="Filter pay reports by payment status"
                      style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 8, overflow: 'hidden' }}
                    >
                      {(
                        [
                          ['open', 'Open', ledgerSegmentCounts.open, 'Unpaid and partially paid reports'],
                          ['paid', 'Paid', ledgerSegmentCounts.paid, 'Fully paid reports'],
                          ['all', 'All', ledgerSegmentCounts.all, 'Every report'],
                        ] as const
                      ).map(([v, label, count, hint]) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setPaidSegment(v)}
                          aria-pressed={paidSegment === v}
                          title={hint}
                          style={{
                            font: 'inherit',
                            fontSize: headerShort ? '0.8125rem' : '0.875rem',
                            fontWeight: 600,
                            padding: headerShort ? '0.25rem 0.6rem' : '0.5rem 0.8rem',
                            border: 'none',
                            background: paidSegment === v ? '#2563eb' : 'var(--surface)',
                            color: paidSegment === v ? '#fff' : 'var(--text-700)',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {label} ({count})
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCashAppOpen(true)}
                      title="Upload the Cash App activity export and match sends to staff against recorded payments"
                      style={{
                        ...headerPress,
                        background: 'var(--bg-subtle)',
                        color: 'var(--text-700)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {PAY_RUN_WORDS.cashApp}
                    </button>
                    <Link
                      to={USERS_TAB_PAY_LENS_PATH}
                      title="Wages, office rates, salary and the vehicle deal live on People → Users → Pay (v2.3702)"
                      style={{ ...headerPress, background: 'var(--bg-subtle)', color: 'var(--text-700)', border: '1px solid var(--border-strong)', borderRadius: 6, fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                    >
                      {PAY_RUN_WORDS.payConfig} ↗
                    </Link>
                    <button
                      type="button"
                      onClick={onOpenForecast}
                      disabled={forecastDisabled}
                      title={
                        forecastDisabled
                          ? 'Nothing to plan. Every pay report is fully paid.'
                          : 'Plan which unpaid reports your incoming cash pays. Nothing here changes a report.'
                      }
                      style={{
                        ...headerPress,
                        background: 'var(--surface)',
                        color: forecastDisabled ? 'var(--text-faint)' : 'var(--text-700)',
                        border: `1px solid ${forecastDisabled ? 'var(--border)' : 'var(--border-strong)'}`,
                        borderRadius: 6,
                        cursor: forecastDisabled ? 'not-allowed' : 'pointer',
                        fontWeight: 500,
                      }}
                    >
                      {PAY_RUN_WORDS.forecast}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenDraftPayroll}
                      disabled={draftPayrollDisabled}
                      title={
                        draftPayrollDisabled
                          ? EMPTY_HOURS_ROSTER_MESSAGE
                          : undefined
                      }
                      style={{
                        ...headerPress,
                        background: draftPayrollDisabled ? DEAD_PRESS_FILL : '#2563eb',
                        color: draftPayrollDisabled ? DEAD_PRESS_TEXT : 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: draftPayrollDisabled ? 'not-allowed' : 'pointer',
                        fontWeight: 500,
                      }}
                    >
                      {draftPayrollPressWords()}
                    </button>
                  </div>
                </div>,
                )}
                <input
                  id="ledger-person-search"
                  type="search"
                  value={ledgerPersonSearch}
                  onChange={(e) => setLedgerPersonSearch(e.target.value)}
                  placeholder={PAY_RUN_WORDS.searchPlaceholder}
                  autoComplete="off"
                  aria-label="Search ledger by person name"
                  aria-describedby="ledger-person-search-hint"
                  style={{
                    marginTop: '0.75rem',
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '0.35rem 0.5rem',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 4,
                    fontSize: '0.875rem',
                  }}
                />
                <p id="ledger-person-search-hint" style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Search filters the ledger by person name.
                </p>
                </>)}
              </div>
              {payStubs.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
                  No pay reports yet. Use Draft Payroll.
                </p>
              ) : ledgerFilteredPayStubs.length === 0 ? (
                <EmptyState compact {...searchEmptyWords('pay reports', ledgerPersonSearch, () => setLedgerPersonSearch(''))} />
              ) : ledgerVisiblePayStubs.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
                  {paidSegment === 'open'
                    ? `All ${ledgerFilteredPayStubs.length} pay report${ledgerFilteredPayStubs.length === 1 ? ' is' : 's are'} paid — `
                    : `None of the ${ledgerFilteredPayStubs.length} pay report${ledgerFilteredPayStubs.length === 1 ? ' is' : 's are'} fully paid — `}
                  <button
                    type="button"
                    onClick={() => setPaidSegment('all')}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      font: 'inherit',
                      color: 'var(--text-link)',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    show all
                  </button>{' '}
                  to see them.
                </p>
              ) : isMobile ? (
                <PayRunPhoneList reports={ledgerVisiblePayStubs} bands={ledgerWeekBands} figuresById={figuresById} onOpen={(stub) => setSheetStubId(stub.id)} />
              ) : (
                <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 4 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left' }}>Person</th>
                        <th style={{ padding: 0, textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setShowWeekNumber((v) => !v)}
                            aria-pressed={showWeekNumber}
                            title={showWeekNumber ? 'Hide week number' : 'Show week number'}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.3rem',
                              width: '100%',
                              padding: '0.5rem 0.75rem',
                              background: 'none',
                              border: 'none',
                              font: 'inherit',
                              fontWeight: 'inherit',
                              color: 'inherit',
                              cursor: 'pointer',
                            }}
                          >
                            Period
                            <span aria-hidden style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {showWeekNumber ? '(w#) ▾' : '(w#) ▸'}
                            </span>
                          </button>
                        </th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Hours</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Gross Pay</th>
                        <th
                          style={{ padding: '0.5rem 0.75rem', textAlign: 'center', whiteSpace: 'nowrap' }}
                          title="Less (deductions and applied offsets) | Additional pay (quantity × rate). Click an amount to edit."
                        >
                          Less | Additional
                        </th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Net Pay</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Paid to date</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Balance</th>
                        {/* width 1% + nowrap = shrink-to-fit; leftover table width flows to the text columns instead */}
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', width: '1%', whiteSpace: 'nowrap' }}>Payment</th>
                        <th
                          style={{ padding: '0.5rem 0.4rem', textAlign: 'center', whiteSpace: 'nowrap' }}
                          title="Created date - date of the most recent payment - days between period end and the last payment (amber = no payment yet; days outstanding so far)."
                        >
                          Created | Paid | Delay
                        </th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledgerVisiblePayStubs.flatMap((stub, rowIndex) => {
                        const band = ledgerWeekBands.get(rowIndex)
                        const bandRow = band ? (
                          <tr key={`band:${rowIndex}`}>
                            <td
                              colSpan={11}
                              style={{
                                padding: '0.3rem 0.75rem',
                                background: 'var(--bg-subtle)',
                                borderTop: rowIndex === 0 ? 'none' : '1px solid var(--border)',
                                borderBottom: '1px solid var(--border)',
                                fontSize: '0.72rem',
                                color: 'var(--text-700)',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <span style={{ fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                                {ledgerPayPeriodShortLabel(band.periodStart, band.periodEnd, false)}
                              </span>
                              <span style={{ marginLeft: '0.6rem', fontFamily: 'ui-monospace, Menlo, monospace', color: 'var(--text-muted)' }}>
                                {payWeekNumberWord(band.periodStart)}
                              </span>
                              <span style={{ marginLeft: '0.75rem', color: 'var(--text-muted)' }}>
                                {band.count} report{band.count === 1 ? '' : 's'} · <b style={{ color: 'var(--text-700)', fontVariantNumeric: 'tabular-nums' }}>{band.hours.toFixed(2)} h</b> ·{' '}
                                <b style={{ color: 'var(--text-700)' }}>
                                  <AmountSmallCents value={band.gross} />
                                </b>{' '}
                                gross · {band.openCount} open
                              </span>
                            </td>
                          </tr>
                        ) : null
                        const f = figuresById.get(stub.id)
                        if (!f) return bandRow ? [bandRow] : []
                        const { less: lessSum, additional: addSumLedger, net: netPayLedger, paid: paidSum, remaining: rem, lastPaidAt, delay: paymentDelay, hasPaymentDetails: showPayDetail } = f
                        const fully = f.state === 'paid'
                        const paymentLabel = PAY_RUN_STATE_WORDS[f.state]
                        const paymentColor = fully ? '#059669' : f.state === 'partial' ? '#ca8a04' : '#6b7280'
                        const rowEl = (
                        <tr key={stub.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '0.5rem 0.75rem' }}>
                            <button
                              type="button"
                              onClick={() => setPayStubCalendarPerson(stub.person_name)}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                                color: 'var(--text-link)',
                                textDecoration: 'underline',
                                fontSize: 'inherit',
                                fontFamily: 'inherit',
                                textAlign: 'left',
                              }}
                            >
                              {stub.person_name}
                            </button>
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                            {ledgerPayPeriodShortLabel(stub.period_start, stub.period_end, showWeekNumber)}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>{stub.hours_total.toFixed(2)}</td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}><AmountSmallCents value={stub.gross_pay} /></td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {fully ? (
                              <span
                                title="Fully paid — change payments first to edit Less"
                                aria-label={`Less for ${stub.person_name}, ${ledgerPayPeriodShortLabel(stub.period_start, stub.period_end)}: $${formatCurrency(lessSum)}, not editable, fully paid`}
                              >
                                -<AmountSmallCents value={lessSum} prefix="" />
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPayStubLessModalStub(stub)}
                                title="Edit Less (deductions)"
                                aria-label={`Less for ${stub.person_name}, ${ledgerPayPeriodShortLabel(stub.period_start, stub.period_end)}: $${formatCurrency(lessSum)}`}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  cursor: 'pointer',
                                  color: 'var(--text-link)',
                                  textDecoration: 'underline',
                                  fontSize: 'inherit',
                                  fontFamily: 'inherit',
                                }}
                              >
                                -<AmountSmallCents value={lessSum} prefix="" />
                              </button>
                            )}
                            <span style={{ color: 'var(--text-faint)' }}>{' | '}</span>
                            {fully ? (
                              <span
                                title="Fully paid — change payments first to edit Additional"
                                aria-label={`Additional for ${stub.person_name}, ${ledgerPayPeriodShortLabel(stub.period_start, stub.period_end)}: $${formatCurrency(addSumLedger)}, not editable, fully paid`}
                              >
                                <AmountSmallCents value={addSumLedger} prefix="" />
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPayStubAdditionalModalStub(stub)}
                                title="Edit Additional pay lines"
                                aria-label={`Additional for ${stub.person_name}, ${ledgerPayPeriodShortLabel(stub.period_start, stub.period_end)}: $${formatCurrency(addSumLedger)}`}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  cursor: 'pointer',
                                  color: 'var(--text-link)',
                                  textDecoration: 'underline',
                                  fontSize: 'inherit',
                                  fontFamily: 'inherit',
                                }}
                              >
                                <AmountSmallCents value={addSumLedger} prefix="" />
                              </button>
                            )}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}><AmountSmallCents value={netPayLedger} /></td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}><AmountSmallCents value={paidSum} /></td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: '0.35rem',
                                width: '100%',
                              }}
                            >
                              <span>
                                <AmountSmallCents value={rem} />
                              </span>
                              <button
                                type="button"
                                title="Copy balance"
                                aria-label={`Copy balance ${formatCurrency(rem)} for ${stub.person_name}, ${ledgerPayPeriodShortLabel(stub.period_start, stub.period_end)}`}
                                onClick={() => void copyBalance(rem)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  padding: 2,
                                  border: 'none',
                                  background: 'none',
                                  cursor: 'pointer',
                                  borderRadius: 4,
                                  color: 'var(--text-muted)',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.color = '#2563eb'
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.color = '#6b7280'
                                }}
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  viewBox="0 0 640 640"
                                  width={16}
                                  height={16}
                                  aria-hidden
                                  style={{ display: 'block' }}
                                >
                                  <path
                                    fill="currentColor"
                                    d="M480 400L288 400C279.2 400 272 392.8 272 384L272 128C272 119.2 279.2 112 288 112L421.5 112C425.7 112 429.8 113.7 432.8 116.7L491.3 175.2C494.3 178.2 496 182.3 496 186.5L496 384C496 392.8 488.8 400 480 400zM288 448L480 448C515.3 448 544 419.3 544 384L544 186.5C544 169.5 537.3 153.2 525.3 141.2L466.7 82.7C454.7 70.7 438.5 64 421.5 64L288 64C252.7 64 224 92.7 224 128L224 384C224 419.3 252.7 448 288 448zM160 192C124.7 192 96 220.7 96 256L96 512C96 547.3 124.7 576 160 576L352 576C387.3 576 416 547.3 416 512L416 496L368 496L368 512C368 520.8 360.8 528 352 528L160 528C151.2 528 144 520.8 144 512L144 256C144 247.2 151.2 240 160 240L176 240L176 192L160 192z"
                                  />
                                </svg>
                              </button>
                            </span>
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', width: '1%', whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: paymentColor }}>{paymentLabel}</span>
                              {showPayDetail ? (
                                <button
                                  type="button"
                                  onClick={() => openPayStubNoteDetail(stub)}
                                  aria-label="View payment details"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    padding: 0,
                                    border: 'none',
                                    background: 'none',
                                    cursor: 'pointer',
                                    borderRadius: 4,
                                    verticalAlign: 'middle',
                                    color: 'var(--text-link)',
                                  }}
                                >
                                  <PayStubPaidNoteIcon />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => onRecordPayment(stub)}
                                disabled={markingPayStubId === stub.id || fully}
                                title={fully ? 'Fully paid' : 'Record a payment'}
                                style={{ padding: '2px 6px', fontSize: '0.8125rem', background: markingPayStubId === stub.id || fully ? DEAD_PRESS_FILL : '#059669', color: markingPayStubId === stub.id || fully ? DEAD_PRESS_TEXT : 'white', border: 'none', borderRadius: 4, cursor: markingPayStubId === stub.id || fully ? 'not-allowed' : 'pointer' }}
                              >
                                {markingPayStubId === stub.id ? '...' : 'Record payment'}
                              </button>
                            </span>
                          </td>
                          <td style={{ padding: '0.5rem 0.4rem', textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {stub.created_at ? (
                              <span title={`Created ${new Date(stub.created_at).toLocaleDateString()}`}>
                                {shortMonthDay(stub.created_at)}
                              </span>
                            ) : (
                              '—'
                            )}
                            <span style={{ color: 'var(--text-faint)' }}>{' - '}</span>
                            {lastPaidAt ? (
                              <span title={`Last paid ${new Date(lastPaidAt).toLocaleDateString()}`}>
                                {shortMonthDay(lastPaidAt)}
                              </span>
                            ) : (
                              '—'
                            )}
                            <span style={{ color: 'var(--text-faint)' }}>{' - '}</span>
                            {paymentDelay.kind === 'paid' ? (
                              <span title="Days between period end and the last payment.">{paymentDelay.days}d</span>
                            ) : paymentDelay.kind === 'outstanding' ? (
                              <span style={{ color: 'var(--text-amber-700)' }} title="No payment yet — days since period end.">
                                {paymentDelay.days}d
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() => onViewStub(stub)}
                              title="View the pay report in a modal"
                              style={{ padding: '2px 6px', fontSize: '0.8125rem', marginRight: '0.35rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintStub(stub)}
                              style={{ padding: '2px 6px', fontSize: '0.8125rem', marginRight: canDeletePayReports ? '0.35rem' : 0, background: '#6b7280', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
                            >
                              Print
                            </button>
                            {canDeletePayReports && (
                              <button
                                type="button"
                                onClick={() => onRequestDeleteStub(stub)}
                                disabled={deletingPayStubId === stub.id}
                                title="Delete pay report"
                                aria-label="Delete pay report"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  padding: 2,
                                  marginLeft: '0.35rem',
                                  background: 'none',
                                  border: 'none',
                                  borderRadius: 4,
                                  color: deletingPayStubId === stub.id ? 'var(--text-faint)' : 'var(--text-red-600)',
                                  cursor: deletingPayStubId === stub.id ? 'not-allowed' : 'pointer',
                                  verticalAlign: 'middle',
                                }}
                              >
                                {deletingPayStubId === stub.id ? (
                                  <span style={{ fontSize: '0.75rem', lineHeight: 1, color: 'var(--text-faint)' }}>…</span>
                                ) : (
                                  <PayStubDeleteIcon color="currentColor" size={16} />
                                )}
                              </button>
                            )}
                          </td>
                        </tr>
                        )
                        return bandRow ? [bandRow, rowEl] : [rowEl]
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {ledgerVisiblePayStubs.length > 0 && ledgerHiddenBySegment ? (
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {ledgerHiddenBySegment.count} {ledgerHiddenBySegment.label} report{ledgerHiddenBySegment.count === 1 ? '' : 's'} hidden —{' '}
                  <button
                    type="button"
                    onClick={() => setPaidSegment('all')}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      font: 'inherit',
                      color: 'var(--text-link)',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    show all
                  </button>
                </p>
              ) : null}
            </section>
          </>
        )}
      </div>

      {isMobile && sheetStub && sheetFigures ? (
        <PayRunReportSheet
          report={sheetStub}
          figures={sheetFigures}
          recording={markingPayStubId === sheetStub.id}
          canDelete={canDeletePayReports}
          deleting={deletingPayStubId === sheetStub.id}
          onRecordPayment={() => onRecordPayment(sheetStub)}
          onCopyBalance={() => void copyBalance(sheetFigures.remaining)}
          onView={() => onViewStub(sheetStub)}
          onPrint={() => onPrintStub(sheetStub)}
          onLess={() => setPayStubLessModalStub(sheetStub)}
          onAdditional={() => setPayStubAdditionalModalStub(sheetStub)}
          onPaymentDetails={() => openPayStubNoteDetail(sheetStub)}
          onCalendar={() => setPayStubCalendarPerson(sheetStub.person_name)}
          onDelete={() => onRequestDeleteStub(sheetStub)}
          onClose={() => setSheetStubId(null)}
        />
      ) : null}

      {cashAppOpen ? (
        <CashAppReconcileModal
          stubs={payStubs}
          openReports={cashAppOpenReports}
          paymentsByStubId={payStubPaymentsByStubId}
          users={users}
          payConfigNames={Object.keys(payConfig)}
          authUser={authUser}
          zIndex={Z_PEOPLE_PAY_MODAL}
          onClose={() => setCashAppOpen(false)}
          onRecorded={loadPayStubs}
        />
      ) : null}

      {upcomingModalOpen && upcomingSummary ? (
        <UpcomingPayrollModal
          lines={upcomingSummary.lines}
          currentWeekLabel={(() => {
            const weekStart = payWeekStartYmd(todayYmd)
            return ledgerPayPeriodShortLabel(weekStart, ymdAddDays(weekStart, 6))
          })()}
          formatPeriod={(startYmd, endYmd) => ledgerPayPeriodShortLabel(startYmd, endYmd)}
          zIndex={Z_PEOPLE_PAY_MODAL}
          onClose={() => setUpcomingModalOpen(false)}
          onOpenWeek={(l) => setUpcomingWeekDetail(l)}
        />
      ) : null}

      {upcomingWeekDetail ? (
        <UpcomingWeekSessionsModal
          personName={upcomingWeekDetail.personName}
          userId={upcomingInputs.userIdByPersonName[upcomingWeekDetail.personName] ?? ''}
          weekStartYmd={upcomingWeekDetail.weekStartYmd}
          weekEndYmd={upcomingWeekDetail.weekEndYmd}
          weekLabel={ledgerPayPeriodShortLabel(upcomingWeekDetail.weekStartYmd, upcomingWeekDetail.weekEndYmd)}
          authUserId={authUser?.id ?? null}
          zIndex={Z_PEOPLE_PAY_MODAL + 10}
          onClose={() => setUpcomingWeekDetail(null)}
          onOpenDay={(dateStr) => {
            const uid = upcomingInputs.userIdByPersonName[upcomingWeekDetail.personName]
            if (!uid) return
            onOpenMyTimeForDay({
              dateStr,
              subjectUserId: uid,
              subjectDisplayName: upcomingWeekDetail.personName,
              saveableRange: {
                start: upcomingWeekDetail.weekStartYmd,
                end: upcomingWeekDetail.weekEndYmd,
              },
            })
          }}
          onSessionsMutated={() => setUpcomingLocalTick((n) => n + 1)}
        />
      ) : null}

      {payStubLessModalStub ? (
        <PayStubLessModal
          stub={payStubLessModalStub}
          deductions={payStubDeductionsByStubId[payStubLessModalStub.id] ?? []}
          additionalSum={sumPayStubAdditionalAmounts(payStubAdditionalByStubId[payStubLessModalStub.id] ?? [])}
          payments={payStubPaymentsByStubId[payStubLessModalStub.id] ?? []}
          authUserId={authUser?.id ?? null}
          onClose={() => setPayStubLessModalStub(null)}
          onSaved={async () => {
            await loadPayStubs()
          }}
          showToast={showToast}
        />
      ) : null}

      {payStubAdditionalModalStub ? (
        <PayStubAdditionalModal
          stub={payStubAdditionalModalStub}
          lines={payStubAdditionalByStubId[payStubAdditionalModalStub.id] ?? []}
          deductions={payStubDeductionsByStubId[payStubAdditionalModalStub.id] ?? []}
          payments={payStubPaymentsByStubId[payStubAdditionalModalStub.id] ?? []}
          authUserId={authUser?.id ?? null}
          subjectUserId={payStubAdditionalSubjectUserId}
          baseHourlyWage={payStubAdditionalBaseHourlyWage}
          onOpenMyTimeForDay={({ dateStr, subjectUserId, subjectDisplayName }) => {
            onOpenMyTimeForDay({ dateStr, subjectUserId, subjectDisplayName })
          }}
          onClose={() => setPayStubAdditionalModalStub(null)}
          onSaved={async () => {
            await loadPayStubs()
          }}
          showToast={showToast}
        />
      ) : null}

      {payStubNoteDetail ? (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePayStubNoteDetail()
          }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: Z_PEOPLE_PAY_MODAL, paddingTop: 'var(--app-top-chrome, 0px)' }}
        >
          <div
            role="dialog" data-pay-window
            aria-labelledby="pay-stub-note-detail-title"
            style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 320, maxWidth: 520, width: '100%', maxHeight: 'min(85vh, 100%)', overflow: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="pay-stub-note-detail-title" style={{ margin: '0 0 0.5rem', fontSize: '1.25rem' }}>
              Payment details
            </h2>
            <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              {payStubNoteDetail.person_name} · Pay period{' '}
              {new Date(payStubNoteDetail.period_start + 'T12:00:00').toLocaleDateString()} –{' '}
              {new Date(payStubNoteDetail.period_end + 'T12:00:00').toLocaleDateString()}
            </p>
            {(payStubPaymentsByStubId[payStubNoteDetail.id] ?? []).length > 0 ? (
              <div style={{ marginBottom: '1rem', fontSize: '0.875rem' }}>
                <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Installments</div>
                <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
                  {(payStubPaymentsByStubId[payStubNoteDetail.id] ?? []).map((p) => (
                    <li key={p.id} style={{ marginBottom: '0.5rem' }}>
                      <span style={{ fontWeight: 500 }}><AmountSmallCents value={p.amount} /></span>
                      {' · '}
                      {new Date(p.paid_at).toLocaleDateString()}
                      {p.memo?.trim() ? ` — ${p.memo.trim()}` : ''}
                      <button
                        type="button"
                        onClick={() => void askDeletePayStubPayment(payStubNoteDetail, p)}
                        disabled={deletingPayStubPaymentId === p.id}
                        style={{ ...(narrow640 ? { minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT } : null), marginLeft: '0.5rem', padding: '1px 6px', fontSize: '0.75rem', border: '1px solid #fecaca', background: 'var(--surface)', color: 'var(--text-red-600)', borderRadius: 4, cursor: deletingPayStubPaymentId === p.id ? 'not-allowed' : 'pointer' }}
                      >
                        {deletingPayStubPaymentId === p.id ? '…' : 'Delete'}
                      </button>
                    </li>
                  ))}
                </ul>
                <div style={{ marginTop: '0.5rem', fontWeight: 600 }}>
                  Total paid: <AmountSmallCents value={sumPayStubPaymentAmounts(payStubPaymentsByStubId[payStubNoteDetail.id])} /> · Balance:{' '}
                  <AmountSmallCents value={
                    remainingPayStubBalance(
                      stubNetPay(
                        payStubNoteDetail.gross_pay,
                        sumPayStubDeductionAmounts(payStubDeductionsByStubId[payStubNoteDetail.id] ?? []),
                        sumPayStubAdditionalAmounts(payStubAdditionalByStubId[payStubNoteDetail.id] ?? []),
                      ),
                      sumPayStubPaymentAmounts(payStubPaymentsByStubId[payStubNoteDetail.id]),
                    )
                  } />
                </div>
              </div>
            ) : payStubNoteDetail.paid_note?.trim() ? (
              <div style={{ marginBottom: '1rem', fontSize: '0.875rem' }}>
                <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Legacy memo</div>
                {payStubNoteDetail.paid_at ? (
                  <div style={{ marginBottom: '0.35rem', color: 'var(--text-muted)' }}>
                    Marked paid {new Date(payStubNoteDetail.paid_at).toLocaleDateString()}
                  </div>
                ) : null}
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{payStubNoteDetail.paid_note.trim()}</p>
              </div>
            ) : payStubNoteDetail.paid_at ? (
              <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                Legacy: marked paid {new Date(payStubNoteDetail.paid_at).toLocaleDateString()} (no installment records).
              </p>
            ) : null}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={closePayStubNoteDetail}
                style={{ padding: '0.5rem 1rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {payStubCalendarPerson && (
        <div
          style={{ position: 'fixed', padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: Z_PEOPLE_PAY_MODAL }}
          onClick={() => setPayStubCalendarPerson(null)}
        >
          <div role="dialog" data-pay-window aria-modal="true"
            style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, maxWidth: '95vw', maxHeight: 'min(90vh, 100%)', overflow: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.125rem' }}>{payStubCalendarPerson} — Annual Pay to Date</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label>
                  <span style={{ marginRight: '0.35rem', fontSize: '0.875rem' }}>Year</span>
                  <select
                    value={payStubCalendarYear}
                    onChange={(e) => setPayStubCalendarYear(parseInt(e.target.value, 10))}
                    style={{ padding: '0.35rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                  >
                    {[new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => setPayStubCalendarPerson(null)} style={{ padding: '0.35rem 0.75rem' }}>
                  Close
                </button>
              </div>
            </div>
            {payStubCalendarLoading ? (
              <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
            ) : payStubCalendarData ? (
              <>
                <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.75rem', fontSize: '0.8125rem', flexWrap: 'wrap' }}>
                  <span><span style={{ display: 'inline-block', width: 12, height: 12, background: '#22c55e', marginRight: '0.25rem', verticalAlign: 'middle' }} /> Fully paid</span>
                  <span><span style={{ display: 'inline-block', width: 12, height: 12, background: '#eab308', marginRight: '0.25rem', verticalAlign: 'middle' }} /> Underpaid</span>
                  <span><span style={{ display: 'inline-block', width: 12, height: 12, background: '#f97316', marginRight: '0.25rem', verticalAlign: 'middle' }} /> Overpaid</span>
                  <span><span style={{ display: 'inline-block', width: 12, height: 12, background: 'var(--bg-200)', marginRight: '0.25rem', verticalAlign: 'middle' }} /> No hours</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1, background: 'var(--bg-200)', border: '1px solid var(--border)', fontSize: '0.625rem' }}>
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d} style={{ background: 'var(--bg-subtle)', padding: '0.25rem', textAlign: 'center', fontWeight: 600 }}>
                      {d}
                    </div>
                  ))}
                  {(() => {
                    const jan1 = new Date(payStubCalendarYear, 0, 1)
                    const firstSunday = new Date(jan1)
                    firstSunday.setDate(jan1.getDate() - jan1.getDay())
                    const dec31 = new Date(payStubCalendarYear, 11, 31)
                    const lastSunday = new Date(dec31)
                    lastSunday.setDate(dec31.getDate() + (6 - dec31.getDay()))
                    const cells: Array<{ date: string; earned: number; paid: number } | null> = []
                    const d = new Date(firstSunday)
                    while (d <= lastSunday) {
                      const key = localCalendarDayKey(d)
                      const inYear = d.getFullYear() === payStubCalendarYear
                      if (inYear && payStubCalendarData) {
                        const earned = payStubCalendarData.earnedByDate[key] ?? 0
                        const paid = payStubCalendarData.paidByDate[key] ?? 0
                        cells.push({ date: key, earned, paid })
                      } else {
                        cells.push(null)
                      }
                      d.setDate(d.getDate() + 1)
                    }
                    return cells.map((cell, idx) => {
                      if (!cell) {
                        return <div key={idx} style={{ background: 'var(--bg-muted)', minHeight: 10 }} />
                      }
                      const { date, earned, paid } = cell
                      const tol = 0.01
                      let bg = '#e5e7eb'
                      let title = `${date}: no hours`
                      if (earned > 0 || paid > 0) {
                        if (paid > earned + tol) {
                          bg = '#f97316'
                          title = `${date}: $${formatCurrency(earned)} earned, $${formatCurrency(paid)} paid (overpaid)`
                        } else if (paid < earned - tol || (paid === 0 && earned > 0)) {
                          bg = '#eab308'
                          title = `${date}: $${formatCurrency(earned)} earned, $${formatCurrency(paid)} paid (underpaid)`
                        } else {
                          bg = '#22c55e'
                          title = `${date}: $${formatCurrency(earned)} earned, $${formatCurrency(paid)} paid`
                        }
                      }
                      return (
                        <div
                          key={idx}
                          style={{ background: bg, minHeight: 10, cursor: 'default' }}
                          title={title}
                        />
                      )
                    })
                  })()}
                </div>
                {payStubCalendarData && (
                  <div style={{ marginTop: '1rem', fontSize: '0.875rem', display: 'flex', gap: '1.5rem' }}>
                    <span>Earned YTD: <AmountSmallCents value={Object.values(payStubCalendarData.earnedByDate).reduce((s, v) => s + v, 0)} /></span>
                    <span>Paid YTD: <AmountSmallCents value={Object.values(payStubCalendarData.paidByDate).reduce((s, v) => s + v, 0)} /></span>
                    <span>
                      Unpaid:{' '}
                      <AmountSmallCents value={
                        Object.entries(payStubCalendarData.earnedByDate).reduce(
                          (s, [k, earned]) => s + Math.max(0, earned - (payStubCalendarData.paidByDate[k] ?? 0)),
                          0
                        )
                      } />
                    </span>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  )
}
