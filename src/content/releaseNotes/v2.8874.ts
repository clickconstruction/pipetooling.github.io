import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8874',
  date: '2026-11-29',
  title: 'Job Mode: clocked in to a job that asks for a paper',
  kind: 'fix',
  highlights: [
    'If a job starts asking for a paper while you are clocked in to it, the card now says Papers to sign and shows the paper below.',
    'Before, it said Clocked in and No job or bid linked yet.',
  ],
}

export default note
