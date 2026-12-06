import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9408',
  date: '2026-12-06',
  title: 'People hours: the row of eleven days opens on today the first time too',
  kind: 'fix',
  highlights: [
    'On a phone, Week & sessions still opened its row of days at the left end the first time, with today off the right edge.',
    'The row now slides to the chosen day once it has its final widths, not only when the day changes.',
  ],
}

export default note
