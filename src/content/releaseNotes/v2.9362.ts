import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9362',
  date: '2026-12-05',
  title: 'Margin report: print what we made on a general contractor’s work',
  kind: 'feature',
  roles: ['dev', 'master_technician'],
  highlights: [
    'A company’s page has a new Margin report press. It opens a two-sheet paper, ready to print.',
    'The first sheet leads with our margin on their jobs, counted two ways for unpaid work, against the 20% we aim for.',
    'The second sheet lists every job with its price, costs, what is paid and where it stands.',
    'Pick the day jobs count from at the top. It opens at April 1, 2026.',
  ],
}

export default note
