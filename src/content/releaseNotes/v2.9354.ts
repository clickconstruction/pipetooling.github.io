import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9354',
  date: '2026-12-04',
  title: 'The Console: a band’s total of a thousand or more reads with its comma',
  kind: 'fix',
  highlights: [
    'A band’s bar now reads 1,304 waiting, never 1304 waiting.',
    'The count of a robot’s line that needs a person reads the same way.',
    'The tiles and each step’s own count already did.',
  ],
}

export default note
