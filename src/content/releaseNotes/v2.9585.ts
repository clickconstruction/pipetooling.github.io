import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9585',
  date: '2026-12-09',
  title: 'Bid Board Health: a person’s breakdown shows their win rate by bid size, against the company',
  kind: 'feature',
  highlights: [
    'The Breakdown window on a People card has a new block: By the size of the bid, against the company.',
    'Each size has a green bar for the person’s won rate by dollars and a dark mark for the company’s rate on the same board.',
    'The figure after the rate is the gap to the company in points, and a line under the bar says what the person’s bids of that size hold.',
    'On a wide screen the window is now two columns. On a phone it stays one.',
  ],
}

export default note
