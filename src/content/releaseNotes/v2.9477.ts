import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9477',
  date: '2026-12-07',
  title: 'Bids of the day: a bid you cannot read no longer counts as worked on',
  kind: 'fix',
  highlights: [
    'The app counts time on the bid named in the Bids page’s address. An address naming a bid a person cannot read still counted, and their clock out listed it as A bid.',
    'Now the app asks once whether the person can read the bid. A bid they cannot read sends no time and is not listed at clock out.',
    'A bid you can read counts as before.',
  ],
}

export default note
