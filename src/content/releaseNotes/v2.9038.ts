import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9038',
  date: '2026-11-29',
  title: 'Document builder: the Sub NDA no longer shows Not read by an attorney or Mark it read',
  kind: 'fix',
  highlights: [
    'The Sub NDA’s row and its open bar no longer show the chip Not read by an attorney, and the Mark it read button is gone.',
    'The insurance builder keeps its own chip and button, Not checked by your insurance agent.',
    'Sending the Sub NDA to a GC still asks you to tick Send it anyway.',
  ],
}

export default note
