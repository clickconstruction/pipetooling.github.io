import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9377',
  date: '2026-12-05',
  title: 'Banking on a phone: the open tab is in view when the page opens',
  kind: 'fix',
  highlights: [
    'On a phone Banking opened with its lit tab past the right edge of the row. Nothing said which tab was open until you slid the row by hand.',
    'The row now slides by itself to show the open tab, when the page opens and each time you pick a tab.',
  ],
}

export default note
