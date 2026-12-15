import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9786',
  date: '2026-12-15',
  title: 'See when the Scoreboard tab shows last month’s place',
  kind: 'fix',
  roles: ['master_technician', 'dev'],
  highlights: [
    'A rank alone is for this month. In December, Nov #14 means the latest rank is from November.',
    'Screen readers give the full month and year for last month’s place.',
  ],
}

export default note
