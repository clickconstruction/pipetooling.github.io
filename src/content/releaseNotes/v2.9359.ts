import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9359',
  date: '2026-12-05',
  title: 'The Console: a tile says which lines its oldest wait is among',
  kind: 'fix',
  highlights: [
    'Some lines do not say how long their oldest has waited, so an older wait can stand on one of them.',
    'When such a line has something waiting, the tile now reads: Of the lines that say how long, the oldest has waited 12 days.',
    'When every line with something waiting says how long, the tile reads as before.',
  ],
}

export default note
