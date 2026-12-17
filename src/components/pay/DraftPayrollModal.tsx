import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DRAFT_PAYROLL_NEXT_TALLY_COPY, TALLY_PAYROLL_HREF, draftPayrollAllGenerated } from '../../lib/people/payWeekLinks'
import { countedLabel } from '../../lib/batchWords'
import { formatCurrency } from '../../lib/format'
import {
  isPayStubFullyPaid,
  remainingPayStubBalance,
  sumPayStubPaymentAmounts,
  type PayStubPaymentRow,
} from '../../lib/payStubPayments'
import {
  type PayStubAdditionalLineRow,
  type PayStubDeductionRow,
  stubNetPay,
  sumPayStubAdditionalAmounts,
  sumPayStubDeductionAmounts,
} from '../../lib/payStubDeductions'
import { draftPayrollRowCashDue } from '../../lib/draftPayrollPreviewCost'
import { peopleMissingPayReports } from '../../lib/pay/missingPayReports'
import { bulkPayReportWords, type PayReportFailure } from '../../lib/pay/bulkPayReports'
import { EMPTY_HOURS_ROSTER_MESSAGE } from '../../lib/people/hoursGridRoster'
import { PayStubDeleteIcon } from './PayStubDeleteIcon'
import { isoWeekNumberFromGregorianYmd, localCalendarDayKey, ymdAddDays } from '../../utils/dateUtils'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { lastPayStubPaymentPaidAt } from '../../lib/payStubPayments'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { ESTIMATE_CHIP_TITLE, draftPayrollBars, pendingChipTitle, pendingChipWords, type DraftPayrollRowBarInput } from '../../lib/pay/draftPayrollBars'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { openPayStubWindow } from '../../lib/peopleDocuments/buildPayStubHtml'
import { PayStubViewModal } from './PayStubViewModal'
import { DraftPayrollPhoneList, DraftPayrollPhonePeriod, type DraftPayrollPhoneRow } from './DraftPayrollPhone'
import { DraftPayrollMoney, DraftPayrollPendingDot, DraftPayrollPeriodBar, DraftPayrollRowBarCell, DraftPayrollSalaryChip } from './DraftPayrollBars'

/** Matches People Pay History `PayStubRow` so callbacks can pass stubs through to `viewPayStub` / `openPayStubMarkPaidModal`. */
export type DraftPayrollPayStub = {
  id: string
  person_name: string
  period_start: string
  period_end: string
  hours_total: number
  gross_pay: number
  created_at: string | null
  paid_at: string | null
  paid_by: string | null
  paid_note: string | null
}

export type RunPayrollReviewDayItem = { workDate: string; issue: 'not_correct' | 'missing_job' }

function getDaysInRange(start: string, end: string): string[] {
  const days: string[] = []
  const d = new Date(start + 'T12:00:00')
  const endD = new Date(end + 'T12:00:00')
  while (d <= endD) {
    days.push(localCalendarDayKey(d))
    d.setDate(d.getDate() + 1)
  }
  return days
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildDraftPayrollPrintHtml(opts: {
  periodStart: string
  periodEnd: string
  people: string[]
  days: string[]
  paidCount: number
  rosterCount: number
  totalAmount: number
  leftUnpaid: number
  getEffectiveHours: (person: string, date: string) => number
  getCashDueForPerson: (person: string) => number
}): string {
  const rowsHtml = opts.people
    .map((person) => {
      const hours = opts.days.reduce((s, d) => s + opts.getEffectiveHours(person, d), 0)
      const cashDue = opts.getCashDueForPerson(person)
      return `<tr><td>${escapeHtml(person)}</td><td class="num">${hours.toFixed(2)}</td><td class="num">$${formatCurrency(cashDue)}</td></tr>`
    })
    .join('')
  const weekNum = isoWeekNumberFromGregorianYmd(ymdAddDays(opts.periodStart, 4))
  const periodPlain =
    weekNum === null
      ? `${opts.periodStart} – ${opts.periodEnd}`
      : `${opts.periodStart} – ${opts.periodEnd} (Week ${weekNum})`
  const titleEscaped = escapeHtml(periodPlain)
  const generated = escapeHtml(new Date().toLocaleString())
  const summaryLine = `${opts.paidCount} of ${opts.rosterCount} paid · Total: $${formatCurrency(opts.totalAmount)} | Left: $${formatCurrency(opts.leftUnpaid)}`
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Draft Payroll ${titleEscaped}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; margin: 1.25rem; color: #111827; }
    h1 { font-size: 1.25rem; margin: 0 0 0.35rem; }
    .period { color: #4b5563; margin: 0 0 1rem; font-size: 0.95rem; }
    .summary { color: #6b7280; margin: 0 0 1rem; font-size: 0.875rem; text-align: left; }
    table { border-collapse: collapse; width: 100%; max-width: 560px; }
    th, td { border: 1px solid #e5e7eb; padding: 0.45rem 0.65rem; text-align: left; font-size: 0.9rem; }
    th { background: #f9fafb; font-weight: 600; }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .footer { margin-top: 1.25rem; font-size: 0.8rem; color: #6b7280; }
  </style>
</head>
<body>
  <h1>Draft Payroll</h1>
  <p class="period">Period ${titleEscaped}</p>
  <p class="summary">${summaryLine}</p>
  <table>
    <thead><tr><th>Person</th><th class="num">Hours</th><th class="num">Cash Due</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <p class="footer">Generated ${generated}</p>
</body>
</html>`
}

export type DraftPayrollModalProps = {
  open: boolean
  onClose: () => void
  zIndex: number
  periodStart: string
  periodEnd: string
  onChangePeriodStart: (v: string) => void
  onChangePeriodEnd: (v: string) => void
  onShiftWeek: (delta: number) => void
  bulkGenerating: boolean
  pendingLoading: boolean
  pendingError: string | null
  pendingCount: number | null
  canAccessHours: boolean
  onOpenHoursForPeriod: (start: string, end: string) => void
  peopleNames: string[]
  payStubs: DraftPayrollPayStub[]
  payStubPaymentsByStubId: Record<string, PayStubPaymentRow[]>
  payStubDeductionsByStubId: Record<string, PayStubDeductionRow[]>
  payStubAdditionalByStubId: Record<string, PayStubAdditionalLineRow[]>
  getCostForPersonDate: (person: string, date: string) => number
  getEffectiveHours: (person: string, date: string) => number
  getRunPayrollReviewDayItems: (personName: string, periodDays: string[]) => RunPayrollReviewDayItem[]
  onBulkGenerateRemaining: () => void | Promise<void>
  /** Generate N reports keeps going past a failure (punch list #184): who did not generate, with the reason. */
  bulkFailures?: ReadonlyArray<PayReportFailure>
  /** Try one of them again. */
  onRetryBulkFailure?: (person: string) => void
  /** Who is being tried again, else null. */
  retryingBulkPerson?: string | null
  onGenerateReport: (person: string) => void | Promise<void>
  onViewStub: (stub: DraftPayrollPayStub) => void | Promise<void>
  onRecordPayment: (stub: DraftPayrollPayStub) => void
  canDeletePayReports: boolean
  onRequestDeleteStub: (stub: DraftPayrollPayStub) => void
  deletingPayStubId: string | null
  markingPayStubId: string | null
  generatingPayStubPerson: string | null
  showToast: (message: string, variant: 'success' | 'error' | 'warning' | 'info') => void
  onNavigateToHoursForReviewDate: (workDate: string, personName: string) => void
  onOpenHoursBreakdown: (personName: string) => void
  /** Catch-up scan (v2.2034): unreported earlier person-weeks. Null = scan not done. */
  catchUpCount?: number | null
  onOpenCatchUp?: () => void
  /** Punch list #217: the pending sessions by pay name, for the amber dots on the rows they belong to. */
  pendingByPerson?: Readonly<Record<string, number>>
  /** Punch list #217: who is salaried, for the *salary 8h* chip. */
  isSalaryPerson?: (person: string) => boolean
  /** A salaried person's week, Sunday first, for the chip's figure; 8 h Mon–Fri when left out. */
  salaryWeek?: (person: string) => readonly number[]
}

export function DraftPayrollModal({
  open,
  onClose,
  zIndex,
  periodStart: start,
  periodEnd: end,
  onChangePeriodStart,
  onChangePeriodEnd,
  onShiftWeek,
  bulkGenerating,
  pendingLoading,
  pendingError,
  pendingCount,
  canAccessHours,
  onOpenHoursForPeriod,
  peopleNames,
  payStubs,
  payStubPaymentsByStubId,
  payStubDeductionsByStubId,
  payStubAdditionalByStubId,
  getCostForPersonDate,
  getEffectiveHours,
  getRunPayrollReviewDayItems,
  onBulkGenerateRemaining,
  bulkFailures = [],
  onRetryBulkFailure,
  retryingBulkPerson = null,
  onGenerateReport,
  onViewStub,
  onRecordPayment,
  canDeletePayReports,
  onRequestDeleteStub,
  deletingPayStubId,
  markingPayStubId,
  generatingPayStubPerson,
  showToast,
  onNavigateToHoursForReviewDate,
  onOpenHoursBreakdown,
  catchUpCount,
  onOpenCatchUp,
  pendingByPerson,
  isSalaryPerson,
  salaryWeek,
}: DraftPayrollModalProps) {
  const [reviewDaysDetail, setReviewDaysDetail] = useState<{
    personName: string
    items: RunPayrollReviewDayItem[]
  } | null>(null)
  const [showZeroHours, setShowZeroHours] = useState(false)
  const narrow = useNarrowViewport640()
  /** The printable summary, held here when it opens in the app: on a phone, and where the new tab is refused. */
  const [printHtml, setPrintHtml] = useState<string | null>(null)

  useEffect(() => {
    if (!open) setReviewDaysDetail(null)
  }, [open])

  useEffect(() => {
    if (!open) setShowZeroHours(false)
  }, [open])

  useEffect(() => {
    if (!open || !reviewDaysDetail) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setReviewDaysDetail(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, reviewDaysDetail])

  if (!open) return null

  const days = getDaysInRange(start, end)
  const paidCount = peopleNames.filter((person) => {
    const stub = payStubs.find((s) => s.person_name === person && s.period_start <= end && s.period_end >= start)
    if (!stub) return false
    const paidSum = sumPayStubPaymentAmounts(payStubPaymentsByStubId[stub.id])
    const net = stubNetPay(
      stub.gross_pay,
      sumPayStubDeductionAmounts(payStubDeductionsByStubId[stub.id] ?? []),
      sumPayStubAdditionalAmounts(payStubAdditionalByStubId[stub.id] ?? []),
    )
    return isPayStubFullyPaid(net, paidSum)
  }).length
  const totalAmount = peopleNames.reduce((sum, person) => {
    const stub = payStubs.find((s) => s.person_name === person && s.period_start <= end && s.period_end >= start)
    if (stub) return sum + stub.gross_pay
    return sum + days.reduce((s, d) => s + getCostForPersonDate(person, d), 0)
  }, 0)
  const leftUnpaid = peopleNames.reduce((sum, person) => {
    const stub = payStubs.find((s) => s.person_name === person && s.period_start <= end && s.period_end >= start)
    const estGross = days.reduce((s, d) => s + getCostForPersonDate(person, d), 0)
    if (stub) {
      const paidSum = sumPayStubPaymentAmounts(payStubPaymentsByStubId[stub.id])
      const net = stubNetPay(
        stub.gross_pay,
        sumPayStubDeductionAmounts(payStubDeductionsByStubId[stub.id] ?? []),
        sumPayStubAdditionalAmounts(payStubAdditionalByStubId[stub.id] ?? []),
      )
      if (isPayStubFullyPaid(net, paidSum)) return sum
      return sum + remainingPayStubBalance(net, paidSum)
    }
    if (estGross > 0) return sum + estGross
    return sum
  }, 0)
  const bulkMissingCount = peopleMissingPayReports({ people: peopleNames, payStubs, start, end, days, costForPersonDate: getCostForPersonDate }).length

  const filteredPeople =
    showZeroHours
      ? peopleNames
      : peopleNames.filter((person) => days.reduce((s, d) => s + getEffectiveHours(person, d), 0) > 0)

  const printDisabled =
    peopleNames.length === 0 || start > end || bulkGenerating || filteredPeople.length === 0
  const printDisabledTitle =
    !printDisabled
      ? narrow
        ? 'Open a printable summary'
        : 'Open a printable summary in a new tab'
      : peopleNames.length > 0 && filteredPeople.length === 0
        ? 'Enable Show 0 hours or pick a period with hours.'
        : start > end
          ? 'Invalid date range.'
          : bulkGenerating
            ? 'Wait for generation to finish.'
            : undefined

  function openDraftPayrollPrintTab() {
    if (filteredPeople.length === 0) return
    const html = buildDraftPayrollPrintHtml({
      periodStart: start,
      periodEnd: end,
      people: filteredPeople,
      days,
      paidCount,
      rosterCount: peopleNames.length,
      totalAmount,
      leftUnpaid,
      getEffectiveHours,
      getCashDueForPerson: (person) => {
        const stub = payStubs.find((s) => s.person_name === person && s.period_start <= end && s.period_end >= start)
        const estGross = days.reduce((s, d) => s + getCostForPersonDate(person, d), 0)
        return draftPayrollRowCashDue(stub?.gross_pay, estGross)
      },
    })
    if (narrow || !openPayStubWindow(html, false)) setPrintHtml(html)
  }

  const reviewZ = zIndex + 1

  // Punch list #217 (people-docs-1), built in on the owner's say-so (2026-10-30): the bars are the window's one look.
  const bars = draftPayrollBars(
        peopleNames.map((person): DraftPayrollRowBarInput => {
          const stub = payStubs.find((s) => s.person_name === person && s.period_start <= end && s.period_end >= start)
          const estGross = days.reduce((s, d) => s + getCostForPersonDate(person, d), 0)
          const hours = days.reduce((s, d) => s + getEffectiveHours(person, d), 0)
          const paidAt = stub ? lastPayStubPaymentPaidAt(payStubPaymentsByStubId[stub.id]) : null
          return {
            person,
            hours,
            estGross,
            report: stub
              ? {
                  gross: stub.gross_pay,
                  net: stubNetPay(
                    stub.gross_pay,
                    sumPayStubDeductionAmounts(payStubDeductionsByStubId[stub.id] ?? []),
                    sumPayStubAdditionalAmounts(payStubAdditionalByStubId[stub.id] ?? []),
                  ),
                  paidSum: sumPayStubPaymentAmounts(payStubPaymentsByStubId[stub.id]),
                  paidYmd: paidAt ? calendarYmdInAppTzFromIso(paidAt) : null,
                }
              : null,
            isSalary: isSalaryPerson?.(person) ?? false,
            reviewCount: stub ? 0 : getRunPayrollReviewDayItems(person, days).length,
            pendingSessions: pendingByPerson?.[person] ?? 0,
          }
        }),
      )
  const barsByPerson = new Map(bars.rows.map((r) => [r.person, r] as const))
  const pendingPress = canAccessHours ? () => onOpenHoursForPeriod(start, end) : undefined

  /** What one person's row reads, at a desk and on a phone. Null for someone the bars do not hold. */
  const rowOf = (person: string) => {
    const rowBar = barsByPerson.get(person)
    if (!rowBar) return null
    const stub = payStubs.find((s) => s.person_name === person && s.period_start <= end && s.period_end >= start)
    const hours = days.reduce((s, d) => s + getEffectiveHours(person, d), 0)
    const estGross = days.reduce((s, d) => s + getCostForPersonDate(person, d), 0)
    const reviewItems = getRunPayrollReviewDayItems(person, days)
    const paidSum = stub ? sumPayStubPaymentAmounts(payStubPaymentsByStubId[stub.id]) : 0
    const stubFullyPaid = stub
      ? isPayStubFullyPaid(
          stubNetPay(
            stub.gross_pay,
            sumPayStubDeductionAmounts(payStubDeductionsByStubId[stub.id] ?? []),
            sumPayStubAdditionalAmounts(payStubAdditionalByStubId[stub.id] ?? []),
          ),
          paidSum,
        )
      : false
    return {
      stub,
      hours,
      estGross,
      reviewItems,
      stubFullyPaid,
      isGenerating: generatingPayStubPerson === person,
      rowBar,
      needsReview: !stub && estGross > 0 && reviewItems.length > 0,
      // The owner (2026-10-30): a report with nothing paid on it shows Record payment, blue, in Cash due instead of a bar reading *report due*.
      recordInCashDue: stub != null && !stubFullyPaid && !(paidSum > 0),
    }
  }

  /** A phone row's press hands over the person's report for the period. */
  const withStub = (press: (stub: DraftPayrollPayStub) => void) => (person: string) => {
    const stub = rowOf(person)?.stub
    if (stub) press(stub)
  }

  // T5-03 (J7-9): the pointer across the Draft Payroll → Tally seam, once every report exists; under the table (the
  // owner, 2026-10-30: "perhaps we should move this to the bottom").
  const allGeneratedNote = () =>
    draftPayrollAllGenerated({
      peopleCount: peopleNames.length,
      missingCount: bulkMissingCount,
      stubsInPeriod: payStubs.filter((s) => s.period_start <= end && s.period_end >= start).length,
    }) ? (
      <div
        role="status"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.5rem 0.75rem',
          padding: '0.5rem 0.75rem',
          marginBottom: 0,
          marginTop: '0.25rem',
          border: '1px solid #22c55e',
          background: 'var(--bg-green-tint)',
          color: 'var(--text-green-800)',
          borderRadius: 8,
          fontSize: '0.8125rem',
        }}
      >
        <span style={{ flex: '1 1 260px' }}>{DRAFT_PAYROLL_NEXT_TALLY_COPY}</span>
        <Link to={TALLY_PAYROLL_HREF} style={{ fontWeight: 600, color: 'var(--text-link)', whiteSpace: 'nowrap' }}>
          Open Tally →
        </Link>
      </div>
    ) : null

  const body = (
    <>
          {pendingLoading ? (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 0.75rem', textAlign: 'center' }}>Checking pending approvals…</p>
          ) : null}
          {pendingError ? (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-red-700)', margin: '0 0 0.75rem', textAlign: 'center' }}>{pendingError}</p>
          ) : null}
          {peopleNames.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
              {EMPTY_HOURS_ROSTER_MESSAGE}
            </p>
          ) : (
            <>
              <DraftPayrollPeriodBar bar={bars.period} />
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => void onBulkGenerateRemaining()}
                  disabled={bulkGenerating || bulkMissingCount === 0 || start > end}
                  style={{
                    flex: narrow ? '1 1 60%' : undefined,
                    padding: '0.35rem 0.75rem',
                    fontSize: narrow ? '0.9375rem' : '0.8125rem',
                    fontWeight: 500,
                    background: bulkGenerating || bulkMissingCount === 0 || start > end ? DEAD_PRESS_FILL : '#2563eb',
                    color: bulkGenerating || bulkMissingCount === 0 || start > end ? DEAD_PRESS_TEXT : 'white',
                    border: 'none',
                    borderRadius: 6,
                    cursor: bulkGenerating || bulkMissingCount === 0 || start > end ? 'not-allowed' : 'pointer',
                  }}
                >
                  {bulkGenerating ? 'Generating…' : countedLabel('Generate', bulkMissingCount, 'report')}
                </button>
                <button
                  type="button"
                  onClick={() => openDraftPayrollPrintTab()}
                  disabled={printDisabled}
                  title={printDisabledTitle}
                  aria-label={printDisabledTitle ?? 'Print draft payroll summary in a new tab'}
                  style={{
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.8125rem',
                    fontWeight: 500,
                    background: printDisabled ? 'var(--bg-muted)' : 'var(--surface)',
                    color: printDisabled ? 'var(--text-faint)' : 'var(--text-700)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    cursor: printDisabled ? 'not-allowed' : 'pointer',
                  }}
                >
                  Print
                </button>
                {onOpenCatchUp && catchUpCount != null ? (
                  // Always reachable once the scan resolves — a clean first 8
                  // weeks must not hide the door to "Scan 8 more weeks".
                  <button
                    type="button"
                    onClick={onOpenCatchUp}
                    title="Earlier weeks with hours but no pay report"
                    style={{
                      flex: narrow ? '1 1 auto' : undefined,
                      padding: narrow ? '0.35rem 0.5rem' : '0.35rem 0.75rem',
                      fontSize: narrow ? '0.75rem' : '0.8125rem',
                      fontWeight: catchUpCount > 0 ? 600 : 500,
                      background: catchUpCount > 0 ? 'var(--bg-amber-tint)' : 'var(--surface)',
                      color: catchUpCount > 0 ? 'var(--text-amber-800)' : 'var(--text-muted)',
                      border: catchUpCount > 0 ? '1.5px solid #d97706' : '1px solid var(--border-strong)',
                      borderRadius: 6,
                      cursor: 'pointer',
                    }}
                  >
                    {catchUpCount > 0 ? `⏳ Earlier unreported: ${catchUpCount}` : 'Earlier weeks ✓'}
                  </button>
                ) : null}
                {!pendingLoading && pendingCount != null && pendingCount > 0 ? (
                  pendingPress ? (
                    <button
                      type="button"
                      data-draft-payroll-pending-chip
                      onClick={pendingPress}
                      title={pendingChipTitle(pendingCount)}
                      style={{ flex: narrow ? '1 1 auto' : undefined, padding: '0.25rem 0.6rem', fontSize: '0.75rem', fontWeight: 600, border: '1px solid #f59e0b', borderRadius: 999, background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)', cursor: 'pointer', whiteSpace: 'nowrap' }}
                    >
                      {pendingChipWords(pendingCount)}
                    </button>
                  ) : (
                    <span data-draft-payroll-pending-chip title={pendingChipTitle(pendingCount)} style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', fontWeight: 600, border: '1px solid #f59e0b', borderRadius: 999, background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)', whiteSpace: 'nowrap' }}>
                      {pendingChipWords(pendingCount)}
                    </span>
                  )
                ) : null}
              </div>
              {bulkFailures.length > 0 ? (
                // Generate N reports went on past these (punch list #184): each stays here with the reason and a Try again door.
                <div
                  role="status"
                  data-draft-payroll-failed
                  style={{
                    padding: '0.5rem 0.75rem',
                    marginBottom: '0.75rem',
                    border: '1px solid var(--border-red)',
                    background: 'var(--bg-red-tint)',
                    color: 'var(--text-red-700)',
                    borderRadius: 8,
                    fontSize: '0.8125rem',
                  }}
                >
                  <strong>{bulkPayReportWords(0, bulkFailures.length).head}</strong>
                  <ul style={{ margin: '0.35rem 0 0', paddingLeft: 0, listStyle: 'none', display: 'grid', gap: '0.3rem' }}>
                    {bulkFailures.map((f) => (
                      <li key={f.person} data-draft-payroll-failed-person={f.person} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.25rem 0.6rem' }}>
                        <span style={{ fontWeight: 600 }}>{f.person}</span>
                        <span style={{ flex: '1 1 14rem', minWidth: 0, overflowWrap: 'anywhere' }}>{f.why}</span>
                        {onRetryBulkFailure ? (
                          <button
                            type="button"
                            disabled={bulkGenerating || retryingBulkPerson != null}
                            onClick={() => onRetryBulkFailure(f.person)}
                            style={{
                              padding: '0.2rem 0.55rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              border: '1px solid var(--border-red)',
                              borderRadius: 6,
                              background: 'var(--surface)',
                              color: 'var(--text-red-700)',
                              cursor: bulkGenerating || retryingBulkPerson != null ? 'not-allowed' : 'pointer',
                            }}
                          >
                            {retryingBulkPerson === f.person ? 'Trying…' : 'Try again ▸'}
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {narrow ? (
                filteredPeople.length === 0 ? (
                  <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                    Everyone has 0 hours for this period. Enable <strong>Show 0 hours</strong> to list them.
                  </p>
                ) : (
                  <DraftPayrollPhoneList
                    rows={filteredPeople.flatMap((person): DraftPayrollPhoneRow[] => {
                      const row = rowOf(person)
                      if (!row) return []
                      const { stub } = row
                      return [
                        {
                          person,
                          hours: row.hours,
                          amount: draftPayrollRowCashDue(stub?.gross_pay, row.estGross),
                          bar: row.rowBar,
                          salaryWeek: salaryWeek?.(person),
                          report: stub ? (row.stubFullyPaid ? 'paid' : 'open') : 'none',
                          canGenerate: row.estGross > 0 && !bulkGenerating,
                          generating: row.isGenerating,
                          recording: stub != null && markingPayStubId === stub.id,
                          deleting: stub != null && deletingPayStubId === stub.id,
                          needsReview: row.needsReview,
                        },
                      ]
                    })}
                    canDelete={canDeletePayReports}
                    onPending={pendingPress}
                    onHours={onOpenHoursBreakdown}
                    onReview={(person) => setReviewDaysDetail({ personName: person, items: rowOf(person)?.reviewItems ?? [] })}
                    onGenerate={(person) => void onGenerateReport(person)}
                    onRecordPayment={withStub(onRecordPayment)}
                    onView={withStub((stub) => void onViewStub(stub))}
                    onDelete={withStub(onRequestDeleteStub)}
                  />
                )
              ) : (
              <div style={{ overflowX: 'auto', marginBottom: '1rem' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left' }}>Person</th>
                      {/* width 1% + nowrap (the owner, 2026-10-30): the column is as wide as its widest press or bar, no wider. */}
                      <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center', width: '1%', whiteSpace: 'nowrap' }}>Cash due</th>
                      <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Hours</th>
                      <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>$</th>
                      <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPeople.length === 0 && peopleNames.length > 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: '0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                          Everyone has 0 hours for this period. Enable <strong>Show 0 hours</strong> to list them.
                        </td>
                      </tr>
                    ) : null}
                    {filteredPeople.map((person) => {
                      const row = rowOf(person)
                      if (!row) return null
                      const { stub, hours, estGross, reviewItems, stubFullyPaid, isGenerating, rowBar, needsReview, recordInCashDue } = row
                      return (
                        <tr key={person} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '0.5rem 0.75rem' }}>
                            {person}
                            {rowBar.pendingSessions > 0 ? <DraftPayrollPendingDot n={rowBar.pendingSessions} onPress={pendingPress} /> : null}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', whiteSpace: 'nowrap', textAlign: 'center' }}>
                              {recordInCashDue && stub ? (
                                <button
                                  type="button"
                                  data-draft-payroll-record-in-cash-due
                                  onClick={() => onRecordPayment(stub)}
                                  disabled={markingPayStubId === stub.id}
                                  title={rowBar.words}
                                  style={{
                                    padding: '2px 8px',
                                    fontSize: '0.8125rem',
                                    background: markingPayStubId === stub.id ? DEAD_PRESS_FILL : '#2563eb',
                                    color: markingPayStubId === stub.id ? DEAD_PRESS_TEXT : 'white',
                                    border: 'none',
                                    borderRadius: 4,
                                    cursor: markingPayStubId === stub.id ? 'not-allowed' : 'pointer',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {markingPayStubId === stub.id ? '...' : 'Record payment'}
                                </button>
                              ) : (
                                <DraftPayrollRowBarCell bar={rowBar} onReview={needsReview ? () => setReviewDaysDetail({ personName: person, items: reviewItems }) : undefined} />
                              )}
                            </td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>
                            {hours > 0 ? (
                              <button
                                type="button"
                                onClick={() => onOpenHoursBreakdown(person)}
                                title="Day and job breakdown"
                                aria-label={`Day and job breakdown for ${person}: ${hours.toFixed(2)} hours`}
                                style={{
                                  padding: 0,
                                  margin: 0,
                                  border: 'none',
                                  background: 'none',
                                  cursor: 'pointer',
                                  color: 'var(--text-link)',
                                  textDecoration: 'underline',
                                  fontSize: 'inherit',
                                  fontVariantNumeric: 'tabular-nums',
                                  fontFamily: 'inherit',
                                }}
                              >
                                {hours.toFixed(2)}
                              </button>
                            ) : (
                              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' }}>{hours.toFixed(2)}</span>
                            )}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {/* No est. chip (the owner, 2026-10-30: "drop it"): the no-report-yet pill says it; the hover keeps the words. */}
                            <DraftPayrollMoney amount={draftPayrollRowCashDue(stub?.gross_pay, estGross)} title={rowBar.estimated ? ESTIMATE_CHIP_TITLE : undefined} />
                            {rowBar.salaryFlat ? <DraftPayrollSalaryChip week={salaryWeek?.(person)} /> : null}
                          </td>
                          <td style={{ padding: '0.5rem 0.75rem' }}>
                            {stub ? (
                              // nowrap (the owner, 2026-10-30): the trash sits to the right of View, never under it, once the bars take a column.
                              <span style={{ display: 'inline-flex', gap: '0.35rem', flexWrap: 'nowrap', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                <button
                                  type="button"
                                  onClick={() => void onViewStub(stub)}
                                  style={{
                                    padding: '2px 6px',
                                    fontSize: '0.8125rem',
                                    background: '#6b7280',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: 4,
                                    cursor: 'pointer',
                                  }}
                                >
                                  View
                                </button>
                                {canDeletePayReports ? (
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
                                ) : null}
                                {!stubFullyPaid && !recordInCashDue ? (
                                  <button
                                    type="button"
                                    onClick={() => onRecordPayment(stub)}
                                    disabled={markingPayStubId === stub.id}
                                    style={{
                                      padding: '2px 6px',
                                      fontSize: '0.8125rem',
                                      background: markingPayStubId === stub.id ? DEAD_PRESS_FILL : '#059669',
                                      color: markingPayStubId === stub.id ? DEAD_PRESS_TEXT : 'white',
                                      border: 'none',
                                      borderRadius: 4,
                                      cursor: markingPayStubId === stub.id ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    {markingPayStubId === stub.id ? '...' : 'Record payment'}
                                  </button>
                                ) : null}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void onGenerateReport(person)}
                                disabled={isGenerating || estGross <= 0 || bulkGenerating}
                                style={{
                                  padding: '2px 6px',
                                  fontSize: '0.8125rem',
                                  background: isGenerating || estGross <= 0 || bulkGenerating ? DEAD_PRESS_FILL : '#2563eb',
                                  color: isGenerating || estGross <= 0 || bulkGenerating ? DEAD_PRESS_TEXT : 'white',
                                  border: 'none',
                                  borderRadius: 4,
                                  cursor: isGenerating || estGross <= 0 || bulkGenerating ? 'not-allowed' : 'pointer',
                                }}
                              >
                                {isGenerating ? '...' : 'Report'}
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              )}
              {allGeneratedNote()}
            </>
          )}
    </>
  )

  return (
    <>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex,
          paddingTop: 'var(--app-top-chrome, 0px)',
        }}
      >
        <div role="dialog" data-pay-window aria-modal="true" aria-label="Draft Payroll"
          style={
            narrow
              ? { background: 'var(--surface)', padding: '0.75rem 0.75rem calc(1rem + env(safe-area-inset-bottom, 0px))', width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'auto' }
              : { background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, maxWidth: 600, maxHeight: 'min(85vh, 100%)', overflow: 'auto' }
          }
        >
          <div style={{ marginBottom: '0.35rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: narrow ? 'center' : 'flex-start', marginBottom: '0.5rem', gap: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Draft Payroll</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.8125rem',
                    color: 'var(--text-700)',
                    cursor: 'pointer',
                    margin: 0,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showZeroHours}
                    onChange={(e) => setShowZeroHours(e.target.checked)}
                    disabled={bulkGenerating}
                    aria-label="Show people with zero hours"
                  />
                  Show 0 hours
                </label>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    padding: '0.25rem',
                    minWidth: narrow ? PHONE_PRESS_MIN_HEIGHT : undefined,
                    marginRight: narrow ? '-0.5rem' : undefined,
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    fontSize: '1.25rem',
                    lineHeight: 1,
                    color: 'var(--text-muted)',
                  }}
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
            </div>
            {narrow ? (
              <DraftPayrollPhonePeriod start={start} end={end} busy={bulkGenerating} onShiftWeek={onShiftWeek} onChangeStart={onChangePeriodStart} onChangeEnd={onChangePeriodEnd} />
            ) : (
            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.8125rem', margin: 0 }}>
                <span>Start</span>
                <input
                  type="date"
                  className="generate-pay-reports-date-input"
                  value={start}
                  onChange={(e) => onChangePeriodStart(e.target.value)}
                  disabled={bulkGenerating}
                  style={{
                    padding: '2px 2px',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 4,
                    fontSize: '0.8125rem',
                    lineHeight: 1.3,
                    boxSizing: 'border-box',
                    opacity: bulkGenerating ? 0.6 : 1,
                  }}
                />
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.8125rem', margin: 0 }}>
                <span>End</span>
                <input
                  type="date"
                  className="generate-pay-reports-date-input"
                  value={end}
                  onChange={(e) => onChangePeriodEnd(e.target.value)}
                  disabled={bulkGenerating}
                  style={{
                    padding: '2px 2px',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 4,
                    fontSize: '0.8125rem',
                    lineHeight: 1.3,
                    boxSizing: 'border-box',
                    opacity: bulkGenerating ? 0.6 : 1,
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => onShiftWeek(-1)}
                disabled={bulkGenerating}
                style={{
                  padding: '2px 8px',
                  fontSize: '0.8125rem',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--surface)',
                  borderRadius: 4,
                  cursor: bulkGenerating ? 'not-allowed' : 'pointer',
                  lineHeight: 1.3,
                  opacity: bulkGenerating ? 0.5 : 1,
                }}
              >
                Last week
              </button>
              <button
                type="button"
                onClick={() => onShiftWeek(1)}
                disabled={bulkGenerating}
                style={{
                  padding: '2px 8px',
                  fontSize: '0.8125rem',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--surface)',
                  borderRadius: 4,
                  cursor: bulkGenerating ? 'not-allowed' : 'pointer',
                  lineHeight: 1.3,
                  opacity: bulkGenerating ? 0.5 : 1,
                }}
              >
                Next week
              </button>
            </div>
            )}
          </div>
          {body}
        </div>
      </div>

      {printHtml !== null ? <PayStubViewModal title={`Draft Payroll (${start} – ${end})`} html={printHtml} zIndex={reviewZ} onClose={() => setPrintHtml(null)} /> : null}

      {reviewDaysDetail ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="run-payroll-review-days-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: reviewZ,
            paddingTop: 'var(--app-top-chrome, 0px)',
          }}
          onClick={() => setReviewDaysDetail(null)}
        >
          <div
            data-pay-window
            style={{
              background: 'var(--surface)',
              padding: '1.25rem',
              borderRadius: 8,
              maxWidth: 420,
              maxHeight: 'min(80vh, 100%)',
              overflow: 'auto',
              margin: '1rem',
              boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="run-payroll-review-days-title" style={{ margin: '0 0 0.5rem 0', fontSize: '1.05rem' }}>
              Days needing attention
            </h3>
            <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.875rem', color: 'var(--text-600)' }}>
              <strong>{reviewDaysDetail.personName}</strong>: on the <strong>Hours</strong> tab, mark or clear the <strong>Correct</strong> row for dates below, or assign work in{' '}
              <strong>Crew Jobs / Bids</strong> when hours have no job. Then return here.
            </p>
            <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.875rem', color: 'var(--text-strong)', listStyle: 'disc' }}>
              {reviewDaysDetail.items.map((item) => (
                <li key={`${item.workDate}-${item.issue}`} style={{ marginBottom: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (!canAccessHours) {
                        showToast('You do not have access to the Hours tab.', 'warning')
                        return
                      }
                      const personName = reviewDaysDetail.personName
                      setReviewDaysDetail(null)
                      onNavigateToHoursForReviewDate(item.workDate, personName)
                    }}
                    style={{
                      padding: 0,
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-link)',
                      textDecoration: 'underline',
                      font: 'inherit',
                      fontSize: 'inherit',
                      textAlign: 'left',
                    }}
                  >
                    {new Date(item.workDate + 'T12:00:00').toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </button>
                  <span style={{ marginLeft: '0.35rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                    {item.issue === 'not_correct' ? '— Not marked Correct' : '— No job assigned'}
                  </span>
                </li>
              ))}
            </ul>
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setReviewDaysDetail(null)}
                style={{
                  padding: '0.4rem 0.9rem',
                  fontSize: '0.875rem',
                  background: '#2563eb',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
