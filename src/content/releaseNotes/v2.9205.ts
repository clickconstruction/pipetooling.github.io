import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9205',
  date: '2026-12-02',
  title: 'Contract library: Cancel asks first, and the window lists what would be lost',
  kind: 'fix',
  highlights: [
    "In the Contract library, Cancel on an Add or Edit form used to drop your changes and ask nothing. Now it asks first, as Escape and Close do.",
    'The window that asks now lists what you would lose. Each box you changed has a line, with the old words and then the new.',
    'A long paper is not shown whole. Its line shows only the words around the change.',
    'A form you did not change still closes at once, with no window.',
  ],
}

export default note
