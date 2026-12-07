import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9427',
  date: '2026-12-07',
  title: 'Marking an uploaded document: Close asks before it drops your marks',
  kind: 'fix',
  highlights: [
    'Close on the marking page closed without a word, and marks that were not saved were gone.',
    'It now asks first. Keep marking stays on the page, and Close and lose the marks drops them.',
    'Save for later keeps the marks, as before.',
  ],
}

export default note
