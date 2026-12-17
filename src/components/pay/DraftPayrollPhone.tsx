import { useState, type CSSProperties } from 'react'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { ledgerPayPeriodShortLabel } from '../../lib/pay/payPeriodShortLabel'
import type { DraftPayrollRowBar } from '../../lib/pay/draftPayrollBars'
import { DraftPayrollPendingDot, DraftPayrollRowBarCell, DraftPayrollSalaryChip } from './DraftPayrollBars'
import { PayStubDeleteIcon } from './PayStubDeleteIcon'

const PRESS: CSSProperties = { minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.4rem 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }
const SQUARE: CSSProperties = { ...PRESS, minWidth: PHONE_PRESS_MIN_HEIGHT, padding: 0, fontSize: '1.25rem', lineHeight: 1 }

/**
 * Draft Payroll's period on a phone (punch list #516): one line, a press back, the week, a press on. The week itself
 * opens the two day boxes, so any other run of days is still one press away.
 */
export function DraftPayrollPhonePeriod({ start, end, busy, onShiftWeek, onChangeStart, onChangeEnd }: { start: string; end: string; busy: boolean; onShiftWeek: (delta: number) => void; onChangeStart: (v: string) => void; onChangeEnd: (v: string) => void }) {
  const [days, setDays] = useState(false)
  const readable = start !== '' && end !== ''
  return (
    <div data-draft-payroll-phone-period>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button type="button" aria-label="Last week" disabled={busy} onClick={() => onShiftWeek(-1)} style={SQUARE}>‹</button>
        <button type="button" aria-expanded={days || !readable} disabled={busy} onClick={() => setDays((v) => !v)} style={{ ...PRESS, flex: 1, fontSize: '1rem' }}>
          {readable ? ledgerPayPeriodShortLabel(start, end) : 'Pick the days'}
        </button>
        <button type="button" aria-label="Next week" disabled={busy} onClick={() => onShiftWeek(1)} style={SQUARE}>›</button>
      </div>
      {days || !readable ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.5rem' }}>
          {([['Start', start, onChangeStart], ['End', end, onChangeEnd]] as const).map(([label, value, change]) => (
            <label key={label} style={{ minWidth: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              {label}
              <input type="date" value={value} disabled={busy} onChange={(e) => change(e.target.value)} style={{ display: 'block', width: '100%', minWidth: 0, padding: '0 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit' }} />
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export type DraftPayrollPhoneRow = {
  person: string
  hours: number
  amount: number
  bar: DraftPayrollRowBar
  salaryWeek: readonly number[] | undefined
  /** There is a report for the period. */
  report: 'none' | 'open' | 'paid'
  canGenerate: boolean
  generating: boolean
  recording: boolean
  deleting: boolean
  needsReview: boolean
}

/**
 * Draft Payroll's people on a phone (punch list #516): who, the hours, the amount and where it stands, with the next
 * press beside them. A person with no report has **Report**, an open report **Record payment**, and a paid one
 * **View**. The order is the table's own.
 */
export function DraftPayrollPhoneList({
  rows,
  canDelete,
  onPending,
  onHours,
  onReview,
  onGenerate,
  onRecordPayment,
  onView,
  onDelete,
}: {
  rows: readonly DraftPayrollPhoneRow[]
  canDelete: boolean
  onPending: (() => void) | undefined
  onHours: (person: string) => void
  onReview: (person: string) => void
  onGenerate: (person: string) => void
  onRecordPayment: (person: string) => void
  onView: (person: string) => void
  onDelete: (person: string) => void
}) {
  return (
    <ul data-draft-payroll-phone-list style={{ listStyle: 'none', margin: '0 0 1rem', padding: 0, borderTop: '1px solid var(--border)' }}>
      {rows.map((r) => {
        const generateDead = !r.canGenerate || r.generating
        return (
          <li key={r.person} data-draft-payroll-phone-row={r.person} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem 0.5rem', padding: '0.625rem 0', borderBottom: '1px solid var(--border)' }}>
            <div style={{ flex: '1 1 9rem', minWidth: 0 }}>
              <div style={{ fontSize: '1rem', fontWeight: 600, overflowWrap: 'anywhere' }}>
                {r.person}
                {r.bar.pendingSessions > 0 ? <DraftPayrollPendingDot n={r.bar.pendingSessions} onPress={onPending} /> : null}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 0.75rem', fontVariantNumeric: 'tabular-nums' }}>
                <span style={{ whiteSpace: 'nowrap' }}><WorkedOutValue><Money amount={r.amount} /></WorkedOutValue></span>
                {r.hours > 0 ? (
                  <button type="button" data-press-in-line aria-label={`Day and job breakdown for ${r.person}: ${r.hours.toFixed(2)} hours`} onClick={() => onHours(r.person)} style={{ padding: 0, border: 'none', background: 'none', fontFamily: 'inherit', fontSize: '0.875rem', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer' }}>
                    {r.hours.toFixed(2)} h
                  </button>
                ) : (
                  <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>0.00 h</span>
                )}
                {r.bar.salaryFlat ? <DraftPayrollSalaryChip week={r.salaryWeek} /> : null}
              </div>
              <DraftPayrollRowBarCell bar={r.bar} onReview={r.needsReview ? () => onReview(r.person) : undefined} />
            </div>
            {r.report === 'none' ? (
              <button type="button" disabled={generateDead} onClick={() => onGenerate(r.person)} style={{ ...PRESS, border: 'none', background: generateDead ? DEAD_PRESS_FILL : '#2563eb', color: generateDead ? DEAD_PRESS_TEXT : '#fff', cursor: generateDead ? 'not-allowed' : 'pointer' }}>
                {r.generating ? 'Making…' : 'Report'}
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {r.report === 'open' ? (
                  <button type="button" disabled={r.recording} onClick={() => onRecordPayment(r.person)} style={{ ...PRESS, border: 'none', background: r.recording ? DEAD_PRESS_FILL : '#15803d', color: r.recording ? DEAD_PRESS_TEXT : '#fff', cursor: r.recording ? 'not-allowed' : 'pointer' }}>
                    {r.recording ? 'Saving…' : 'Record payment'}
                  </button>
                ) : null}
                <button type="button" onClick={() => onView(r.person)} style={PRESS}>View</button>
                {canDelete ? (
                  <button type="button" aria-label={`Delete ${r.person}’s pay report`} disabled={r.deleting} onClick={() => onDelete(r.person)} style={{ ...SQUARE, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: r.deleting ? 'var(--text-faint)' : 'var(--text-red-600)', cursor: r.deleting ? 'not-allowed' : 'pointer' }}>
                    {r.deleting ? '…' : <PayStubDeleteIcon color="currentColor" size={18} />}
                  </button>
                ) : null}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
