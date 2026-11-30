import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9025',
  date: '2026-11-29',
  title: 'Documents on a phone: the tabs are one row that slides sideways',
  kind: 'fix',
  highlights: [
    'On a phone the Documents tabs used to wrap into six rows, which pushed the page far down the screen.',
    'They are now one row. Slide it sideways to reach the rest.',
    'The tab you are on is always in view. At a desk nothing changes.',
  ],
}

export default note
