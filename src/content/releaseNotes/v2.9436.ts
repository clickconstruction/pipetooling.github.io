import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9436',
  date: '2026-12-07',
  title: 'People → Hours: a day’s bids show in the week grid',
  kind: 'feature',
  highlights: [
    'A day whose list of bids was kept now has a thin strip of colour along the bottom of its cell, one block a bid.',
    'Hover over the strip or press it to read Bids and their count. On a phone the day’s sheet says it.',
    'The week’s total has one grey line that counts the different bids of the week.',
    'The hours, the pending mark and every press in the grid are where they were. A day with no kept list has no strip.',
  ],
}

export default note
