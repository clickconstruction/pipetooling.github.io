import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9533',
  date: '2026-12-08',
  title: 'Bid Board: chips count the bids in each robot state and narrow the board to one',
  kind: 'feature',
  highlights: [
    'A row of chips over the Bid Board counts the bids in each robot state: Not picked up, Robot working, Waits on you, Done, Blind and Left to you.',
    'One look says how many bids no robot has.',
    'Press a chip to see only those bids. Press it again to see every bid.',
  ],
}

export default note
