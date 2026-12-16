import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9430',
  date: '2026-12-07',
  title: 'Lien desk To do: a job’s open amount is counted once',
  kind: 'fix',
  highlights: [
    'A job with two lien papers in one group had its open amount counted twice in the group’s total.',
    'Each total now counts a job once, however many of its papers are in the group.',
    'Needs you now counts a job once too, when its papers sit in two groups.',
  ],
}

export default note
