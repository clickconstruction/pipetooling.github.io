import type { CSSProperties, ReactNode } from 'react'
import { ArrowLeftRight, ArrowUpRight, ChevronRight, Search, SlidersHorizontal, Split } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Money } from '../Money'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { EMPTY_HOURS_ROSTER_MESSAGE } from '../../lib/people/hoursGridRoster'
import { MONEY_BAR_TONE } from '../../lib/jobs/jobMoneyBar'
import { PAY_RUN_WORDS } from '../../lib/pay/payRunPressWords'
import type { PaidSegment } from '../../lib/people/ledgerPaidSegments'
import { draftPayrollPressWeek } from '../../lib/people/payWeekLinks'
import { USERS_TAB_PAY_LENS_PATH } from '../../lib/people/usersTabLens'

/**
 * People → Pay → Payroll → Pay run, the header at a desk (the owner's pick of 2026-12-17, direction B): two lines,
 * each with one job. The first is what you can do, beside the view's switch. The second is what you are looking
 * at, and it stands on the table it filters, so the count and the dollars are said once.
 *
 * The marks are Draft Payroll's own (`DraftPayrollBars`): blue is owed, green is paid, hatched is no report yet.
 */

const ICON = { size: 15, strokeWidth: 2, 'aria-hidden': true } as const

const PRESS: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  minHeight: 28,
  boxSizing: 'border-box',
  padding: '0.25rem 0.7rem',
  // Longhands, so a press that changes its border colour alone is redrawn right.
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  fontFamily: 'inherit',
  fontSize: '0.8125rem',
  fontWeight: 600,
  lineHeight: 1.4,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
}
const dead: CSSProperties = { color: 'var(--text-faint)', borderColor: 'var(--border)', cursor: 'not-allowed' }

export type PayRunDeskToolsProps = {
  onMatchCashApp: () => void
  onPlanPayouts: () => void
  planPayoutsDisabled: boolean
  onDraftPayroll: () => void
  draftPayrollDisabled: boolean
}

/** The first line's presses: the three tools, each an icon beside its word, then the one filled press. */
export function PayRunDeskTools({ onMatchCashApp, onPlanPayouts, planPayoutsDisabled, onDraftPayroll, draftPayrollDisabled }: PayRunDeskToolsProps) {
  return (
    <div data-pay-run-presses style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginLeft: 'auto', minWidth: 0 }}>
      <button type="button" onClick={onMatchCashApp} title="Upload the Cash App activity export and find the sends with no payment recorded" style={PRESS}>
        <ArrowLeftRight {...ICON} />
        {PAY_RUN_WORDS.cashApp}
      </button>
      <button
        type="button"
        onClick={onPlanPayouts}
        disabled={planPayoutsDisabled}
        title={planPayoutsDisabled ? 'Nothing to plan. Every pay report is fully paid.' : 'Plan which unpaid reports your incoming cash pays. Nothing here changes a report.'}
        style={planPayoutsDisabled ? { ...PRESS, ...dead } : PRESS}
      >
        <Split {...ICON} />
        {PAY_RUN_WORDS.forecast}
      </button>
      <Link to={USERS_TAB_PAY_LENS_PATH} title="Wages, office rates, salaries and vehicle deals, on People → Users → Pay" style={PRESS}>
        <SlidersHorizontal {...ICON} />
        {PAY_RUN_WORDS.payConfig}
        <ArrowUpRight {...ICON} size={13} />
      </Link>
      <button
        type="button"
        onClick={onDraftPayroll}
        disabled={draftPayrollDisabled}
        title={draftPayrollDisabled ? EMPTY_HOURS_ROSTER_MESSAGE : undefined}
        style={{
          ...PRESS,
          borderColor: 'transparent',
          background: draftPayrollDisabled ? DEAD_PRESS_FILL : '#2563eb',
          color: draftPayrollDisabled ? DEAD_PRESS_TEXT : 'white',
          cursor: draftPayrollDisabled ? 'not-allowed' : 'pointer',
        }}
      >
        <span>
          Draft payroll <b style={{ fontWeight: 800 }}>{draftPayrollPressWeek()}</b>
        </span>
      </button>
    </div>
  )
}

const MARK: CSSProperties = { flex: 'none', width: 10, height: 10, borderRadius: 3, boxSizing: 'border-box' }
const MARKS: Record<'owed' | 'paid' | 'none', CSSProperties> = {
  owed: { ...MARK, background: MONEY_BAR_TONE.billed },
  paid: { ...MARK, background: MONEY_BAR_TONE.paid },
  none: { ...MARK, border: '1px solid var(--text-faint)', background: 'repeating-linear-gradient(135deg, var(--text-faint) 0 2px, var(--surface) 2px 4px)' },
}
const VALUE: CSSProperties = { fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)', fontVariantNumeric: 'tabular-nums' }

const figure = (on: boolean): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 7,
  padding: '5px 12px',
  borderStyle: 'solid',
  borderWidth: '0 0 3px',
  borderColor: on ? '#2563eb' : 'transparent',
  borderRadius: on ? '8px 8px 0 0' : 0,
  background: on ? 'var(--surface)' : 'transparent',
  color: 'var(--text-700)',
  fontFamily: 'inherit',
  fontSize: '0.8125rem',
  fontWeight: on ? 650 : 500,
  lineHeight: 1.4,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
})

export type PayRunFiguresProps = {
  segment: PaidSegment
  onSegment: (segment: PaidSegment) => void
  counts: Record<PaidSegment, number>
  /** What the open reports still owe, after what is already paid on them. */
  openDollars: number
  /** Weeks with clocked time and no report, or null while they are read or where there are none. */
  noReport: { weeks: number; dollars: number } | null
  onNoReport: () => void
  search: string
  onSearch: (value: string) => void
}

/** The second line: the reports by whether they are paid, the weeks with no report, and the search for a person. */
export function PayRunFigures({ segment, onSegment, counts, openDollars, noReport, onNoReport, search, onSearch }: PayRunFiguresProps) {
  const part = (key: PaidSegment, label: string, hint: string, mark: ReactNode, dollars?: ReactNode) => (
    <button type="button" aria-pressed={segment === key} onClick={() => onSegment(key)} title={hint} style={figure(segment === key)}>
      {mark}
      {label} <b style={VALUE}>{counts[key]}</b>
      {dollars ? <> {dollars}</> : null}
    </button>
  )
  return (
    <div data-pay-run-figures style={{ display: 'flex', alignItems: 'flex-end', flexWrap: 'wrap', gap: '6px 4px' }}>
      <div role="group" aria-label="Filter pay reports by payment status" style={{ display: 'flex', alignItems: 'flex-end', flexWrap: 'wrap', gap: 4 }}>
        {part(
          'open',
          'Open',
          'Unpaid and partly paid reports, and what is left to pay on them',
          <span aria-hidden="true" style={MARKS.owed} />,
          counts.open > 0 ? <Money amount={openDollars} style={VALUE} /> : null,
        )}
        {part('paid', 'Paid', 'Fully paid reports', <span aria-hidden="true" style={MARKS.paid} />)}
        {part('all', 'All', 'Every report', null)}
      </div>
      {noReport && noReport.weeks > 0 ? (
        <>
          <span aria-hidden="true" style={{ width: 1, height: 20, margin: '0 8px 7px', background: 'var(--border-strong)' }} />
          <button
            type="button"
            onClick={onNoReport}
            title="Each person's weeks with clocked time, pending approval included, and no pay report yet. The dollars are hours times wage. Press for the list."
            style={{ ...figure(false), color: 'var(--text-amber-700)' }}
          >
            <span aria-hidden="true" style={MARKS.none} />
            {PAY_RUN_WORDS.noReport} <b style={{ ...VALUE, color: 'inherit' }}>{noReport.weeks}</b> about <Money amount={noReport.dollars} style={{ ...VALUE, color: 'inherit' }} />
            <ChevronRight {...ICON} size={13} />
          </button>
        </>
      ) : null}
      <span style={{ position: 'relative', display: 'inline-flex', margin: '0 0 6px auto' }}>
        <Search {...ICON} style={{ position: 'absolute', left: 8, top: 7, color: 'var(--text-muted)', pointerEvents: 'none' }} />
        <input
          id="ledger-person-search"
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={PAY_RUN_WORDS.searchPlaceholder}
          autoComplete="off"
          aria-label="Search pay reports by person"
          style={{ width: '11rem', height: 28, boxSizing: 'border-box', padding: '0 0.5rem 0 1.8rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-base)', fontSize: '0.8125rem' }}
        />
      </span>
    </div>
  )
}
