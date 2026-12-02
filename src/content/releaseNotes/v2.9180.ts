import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9180',
  date: '2026-12-02',
  title: 'Lien desk Board: a chip’s card names the year of a day that is not this year',
  kind: 'fix',
  highlights: [
    'Point at a filed lien’s chip and its card said Suit day Wed Dec 15, with no year, for a day a year off.',
    'The card now adds the year whenever the day is not in this year, like Suit day Wed Dec 15, 2027.',
  ],
}

export default note
