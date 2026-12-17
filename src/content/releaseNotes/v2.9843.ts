import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9843',
  date: '2026-12-17',
  title: 'Employment on a phone',
  kind: 'feature',
  highlights: [
    'On a phone, Employment shows the list of people first. Tap one and their page takes its place, with All people at the top to go back.',
    'Your phone’s own Back returns to the list in Employment and in Payroll → Balances. It used to leave the page.',
    'The dates, the pay setup, the time off and the salaried switch are all easy to tap.',
  ],
  roles: ['dev', 'master_technician', 'controller'],
}

export default note
