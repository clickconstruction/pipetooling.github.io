import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8899',
  date: '2026-11-29',
  title: 'Trade partners: Remove from the bench shows only where it will work',
  kind: 'fix',
  highlights: [
    'Remove from the bench… used to show on a company we had emailed, and the press was then refused.',
    'The list now checks for an email we sent, a file they sent and a Messages thread before it shows the press.',
    'The window that asks to be sure says plainly that the row leaves.',
    'If something lands on the company in the moment before you press, the row stays and says why.',
  ],
}

export default note
