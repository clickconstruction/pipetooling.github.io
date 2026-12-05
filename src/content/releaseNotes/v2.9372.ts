import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9372',
  date: '2026-12-05',
  title: 'Checklist: a review tile’s arrow no longer sits on its heading',
  kind: 'fix',
  highlights: [
    'On a phone the middle tile at the top of the Checklist drew its corner arrow over the last letter of Outstanding.',
    'The arrow now has a row of its own at the top of each tile, and the heading starts under it.',
  ],
}

export default note
