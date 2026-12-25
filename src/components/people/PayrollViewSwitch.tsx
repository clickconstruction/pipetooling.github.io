import type { CSSProperties } from 'react'
import { PAYROLL_VIEWS, type PayrollView } from '../../lib/people/payrollViewSwitch'

/**
 * People → Pay → Payroll: the switch between Pay run, Balances and Payments. It stands at the left of the one
 * line under the Pay tabs and is the page's name, since its lit part says which view is open (punch list #470).
 * The page owns the view and the address; this only draws the three parts and reports a press. The lit part is
 * tinted and not filled, so the one filled press on the line is the one that starts the work (2026-12-17).
 */

const SWITCH: CSSProperties = { display: 'inline-flex', flexShrink: 0, border: '1px solid var(--border-strong)', borderRadius: 8, overflow: 'hidden' }
/** A phone's part is 44 px tall, a thumb's press. A computer's keeps the line short. */
const part = (on: boolean, tall: boolean): CSSProperties => ({
  fontFamily: 'inherit',
  fontSize: '0.8rem',
  fontWeight: 650,
  lineHeight: 1.4,
  minHeight: tall ? 44 : undefined,
  padding: '0.25rem 0.8rem',
  border: 'none',
  background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
  color: on ? 'var(--text-blue-700)' : 'var(--text-700)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
})

export function PayrollViewSwitch({ view, onPick, tall = false }: { view: PayrollView; onPick: (view: PayrollView) => void; tall?: boolean }) {
  return (
    <div role="tablist" aria-label="Payroll view" style={SWITCH}>
      {PAYROLL_VIEWS.map((v) => (
        <button key={v.view} type="button" role="tab" aria-selected={view === v.view} onClick={() => onPick(v.view)} style={part(view === v.view, tall)}>
          {v.label}
        </button>
      ))}
    </div>
  )
}
