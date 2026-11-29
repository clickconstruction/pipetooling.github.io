import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8793',
  date: '2026-11-28',
  title: 'Nine areas of the app keep their data shapes in the lowest layer of the code',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code is being sorted into layers so its code check can read one layer at a time and hold less memory.',
    '20 files in the lowest layer read a data shape from a screen above them, in bids, contracts, customers, estimates, GC, materials, pay, prospects and the schedule. Each shape now has a home in the lowest layer.',
    'The list of reads that still cross layers fell from 126 to 104.',
  ],
}

export default note
