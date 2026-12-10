import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9652',
  date: '2026-12-10',
  title: 'A day on bids: the window scrolls, and each session says less',
  kind: 'fix',
  highlights: [
    'A day’s window on People → Hours and in My Time now scrolls. A day in several sessions ran off the bottom of the screen. The title, the Visual and Form switch, and Close and Save stay in view.',
    'Each session’s line is short. It reads like 2 bids. Seen 30 min of 2 h 2 m. The other 1 h 32 m is likely time.',
    'The rule reads once for the day, above the first session: A quiet stretch goes to the bid opened next. A pressed label says it too.',
    'The small line under Where the quiet time went shows on the day’s first list only.',
  ],
}

export default note
