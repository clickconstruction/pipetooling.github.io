import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9358',
  date: '2026-12-05',
  title: 'A GC’s margin report: the arithmetic, ahead of the page',
  kind: 'infra',
  roles: ['dev', 'master_technician'],
  highlights: [
    'The figures of a general contractor’s margin report are now worked out in one place: their jobs, the unpaid ones, the bidding and the two margins.',
    'A job counts as started on its first clocked day, else its first bill, else the day it was added.',
    'Nothing shows in the app yet. The page and its Margin report press come next.',
  ],
}

export default note
