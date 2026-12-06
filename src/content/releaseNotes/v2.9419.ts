import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9419',
  date: '2026-12-06',
  title: 'Documents you uploaded: the line is right after a take-back',
  kind: 'fix',
  highlights: [
    'After Take back on a paper made from an uploaded document, its line still read Out with 1 until the page was loaded again.',
    'The line now reads again when the paper is taken back.',
  ],
}

export default note
