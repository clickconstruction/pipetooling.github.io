/**
 * People → Pay → Payroll: the three views of one tab and the address that names the open one (punch list #470).
 * Pure. The switch that draws them is `src/components/people/PayrollViewSwitch.tsx`.
 *
 * The keys are older than the labels: `reports` is Pay run and `ledger` is Balances (v2.3317 renamed the labels
 * alone), so `?view=ledger&person=<name>` still opens a person on Balances.
 */

export type PayrollView = 'reports' | 'ledger' | 'payments'

/** The views in the order the switch draws them, each with the words on its part of the switch. */
export const PAYROLL_VIEWS: readonly { view: PayrollView; label: string }[] = [
  { view: 'reports', label: 'Pay run' },
  { view: 'ledger', label: 'Balances' },
  { view: 'payments', label: 'Payments' },
]

/** The view an address opens. Pay run carries no `view`, so anything else unknown is Pay run too. */
export function payrollViewFromParam(param: string | null): PayrollView {
  return param === 'ledger' ? 'ledger' : param === 'payments' ? 'payments' : 'reports'
}

/**
 * The address after a press on the switch. Balances keeps the picked person, since the person is its own.
 * Pay run and Payments drop the person, and Pay run drops `view` as well, because it is the view with no name.
 */
export function payrollViewParams(current: URLSearchParams, view: PayrollView): URLSearchParams {
  const next = new URLSearchParams(current)
  if (view === 'reports') next.delete('view')
  else next.set('view', view)
  if (view !== 'ledger') next.delete('person')
  return next
}

/** Where the day pay is counted from is changed: Settle up, on People → Pay → Offsets. */
export const PAY_OFFSETS_HREF = '/people?tab=offsets'
