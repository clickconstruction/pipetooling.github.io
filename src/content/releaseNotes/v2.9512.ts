import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9512',
  date: '2026-12-07',
  title: 'Bids of the day: the kept toast counts the bids left on your list',
  kind: 'fix',
  highlights: [
    'After Keep my list · no bids, the toast said 2 bids. It counted the bids you had taken off as well.',
    'The toast now counts the bids left on the list. With none left it says no bid is on it.',
    'The same holds at clock out, on Done for the day and on the Job Mode card.',
  ],
}

export default note
