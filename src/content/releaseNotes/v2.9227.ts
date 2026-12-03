import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9227',
  date: '2026-12-02',
  title: 'Signing code: the cursor stays in the window after End the code',
  kind: 'fix',
  highlights: [
    'After End the code, the cursor fell to the page behind the window. It now goes to the note that says the code has ended.',
    'It never lands on a press, so a stray Enter makes no new code.',
    'The same holds when a code ends by itself while the cursor is on one of its presses.',
  ],
}

export default note
