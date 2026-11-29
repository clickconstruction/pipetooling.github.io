import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8788',
  date: '2026-11-28',
  title: 'Five shared pieces of the app keep their data shapes in the lowest layer of the code',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code is being sorted into layers so its code check can read one layer at a time and hold less memory.',
    '14 files in the lowest layer read a data shape from a screen piece above them: the searchable list, the guided tour, the report window, the bank transaction window and the confirm window. Each shape now has a home in the lowest layer.',
    'The list of reads that still cross layers fell from 140 to 126.',
  ],
}

export default note
