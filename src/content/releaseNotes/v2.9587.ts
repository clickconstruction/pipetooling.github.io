import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9587',
  date: '2026-12-09',
  title: 'Bid Board Health: a person’s breakdown shows their win rate by GC, against the company',
  kind: 'feature',
  highlights: [
    'The Breakdown window on a People card has a new block: By GC, against the company.',
    'Each GC has a row, the busiest first: bids sent, won, lost and waiting, the person’s won rate by count and the company’s.',
    'Past the five busiest, one row adds the rest up. Press it to open them.',
    'Press a GC to list the person’s bids with it. A rate with * has under 5 marked bids.',
  ],
}

export default note
