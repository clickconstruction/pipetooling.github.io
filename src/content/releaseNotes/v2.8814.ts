import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8814',
  date: '2026-11-29',
  title: 'The lowest layer of the code no longer reads anything from the layers above it',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code is being sorted into layers so its code check can read one layer at a time and hold less memory.',
    '26 files in the lowest layer still read a data shape or a small helper from a layer above them: the Lien desk’s data, a job’s cost events, the Map page’s pins, the legal calls and more. Each now has a home in the lowest layer.',
    'This was the last of four changes. The list of reads that cross layers fell from 83 to 54, and none of the 54 starts in the lowest layer.',
  ],
}

export default note
