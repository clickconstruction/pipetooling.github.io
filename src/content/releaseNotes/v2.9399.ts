import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9399',
  date: '2026-12-06',
  title: 'People → Hours on a phone: the chosen day is in view',
  kind: 'fix',
  highlights: [
    'On a phone, Week & sessions opened its row of eleven days at the left end. Today, the chosen day, was off the right edge.',
    'The row now opens slid to the chosen day, and follows it on Previous day and Next day.',
    'A day you can already see does not move the row. A computer shows all eleven days as before.',
  ],
}

export default note
