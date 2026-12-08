import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9553',
  date: '2026-12-08',
  title: 'Margin report: our crew’s wages come off the margin, with the old figure beside the new one',
  kind: 'feature',
  roles: ['dev', 'master_technician'],
  highlights: [
    'A general contractor’s Margin report now counts our own crew’s wages on their jobs. They are their own line, right under the profit the app shows.',
    'Each clocked hour costs what that person was paid on the day it was clocked. The sheet still shows what both margins read before the wages were counted.',
    'A new table lists each job with its clocked hours, its wages and its profit before and after. The ledger of every job gains the same two columns.',
    'The wages show only for an account that reads pay. For anyone else the sheet counts none and says so.',
  ],
}

export default note
