import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8818',
  date: '2026-11-28',
  title: 'A certificate’s day says its year when it is not this year',
  kind: 'fix',
  highlights: [
    'A certificate of insurance good into next year now names the year, as in Certificate good to Nov 24, 2027. Before, it read Nov 24 and looked a year short.',
    'The same holds for Insured to and Insurance expired beside a company, and for the insurance line on a company’s record.',
    'A day in this year reads as before, with the month and the day alone.',
  ],
}

export default note
