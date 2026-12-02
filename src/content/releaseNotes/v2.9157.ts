import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9157',
  date: '2026-12-02',
  title: 'Payroll → Pay run and Payments: the header stands beside the switch',
  kind: 'feature',
  highlights: [
    'On People → Pay → Payroll, Pay run and Payments have the same one line as Balances. The lit part of the switch is the page’s name, and the title no longer stands under it.',
    'On Pay run the count of open reports and the presses stand beside the switch: Open, Paid and All, Cash App…, People pay config, Forecast and Draft Payroll. On a wide screen that is one line. On a narrower one the presses take a second row.',
    'On Payments the line of totals for the dates you picked stands beside the switch.',
    'Nothing was taken away. Someone who has no switch still sees the Pay run title and header as before.',
  ],
}

export default note
