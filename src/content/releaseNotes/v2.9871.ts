import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9871',
  date: '2026-12-24',
  title: 'Print ledger works on a phone',
  kind: 'fix',
  highlights: [
    'On a phone, Print ledger… → Print now opens the paper in the app and brings up the print sheet. Before, the press did nothing.',
    'At a desk, a browser that blocks the new tab now gets the same window in place of nothing.',
    'It works from Payroll → Balances and from a person’s ledger window.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
