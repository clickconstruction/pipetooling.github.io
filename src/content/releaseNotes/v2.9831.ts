import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9831',
  date: '2026-12-17',
  title: 'Run payroll from a phone',
  kind: 'feature',
  highlights: [
    'On a phone, People, Pay, Payroll is now a list of rows. Each row shows the name, the hours and what is left to pay.',
    'Tap a row to record a payment, copy the balance, view or print the report, or change Less and Additional.',
    'Draft Payroll stays at the top. Forecast, Cash App and People pay config are under More.',
    'Print now works on an iPhone. It used to do nothing there.',
  ],
  roles: ['dev', 'master_technician', 'controller'],
}

export default note
