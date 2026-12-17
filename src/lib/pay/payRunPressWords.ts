/**
 * The names of the Pay run's presses, and the rows of the phone's **More** sheet (punch list #516). One file, so a
 * new name is one edit for a phone and cannot drift between the press and the sheet. Pure.
 */
export const PAY_RUN_WORDS = {
  draftPayroll: 'Draft Payroll',
  forecast: 'Forecast',
  cashApp: 'Cash App…',
  payConfig: 'People pay config',
  upcoming: 'upcoming',
  searchPlaceholder: 'Name…',
} as const

export type PayRunMoreKey = 'forecast' | 'cashApp' | 'payConfig'
export type PayRunMoreRow = { key: PayRunMoreKey; label: string; hint: string; dead: boolean }

/** The More sheet's rows. A press with nothing to act on stays in its place, dead, and its line says why. */
export function payRunMoreRows({ forecastDisabled }: { forecastDisabled: boolean }): PayRunMoreRow[] {
  return [
    {
      key: 'forecast',
      label: PAY_RUN_WORDS.forecast,
      hint: forecastDisabled ? 'Every pay report is paid, so there is nothing to plan.' : 'Plan who gets paid as cash comes in. It changes nothing.',
      dead: forecastDisabled,
    },
    { key: 'cashApp', label: PAY_RUN_WORDS.cashApp, hint: 'Match a Cash App export to the payments recorded here.', dead: false },
    { key: 'payConfig', label: PAY_RUN_WORDS.payConfig, hint: 'Wages, office rates, salary and the vehicle deal.', dead: false },
  ]
}
