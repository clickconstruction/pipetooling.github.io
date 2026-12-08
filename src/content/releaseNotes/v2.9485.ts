import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9485',
  date: '2026-12-07',
  title: 'Checks window: one frame, and the word Checks once',
  kind: 'fix',
  highlights: [
    'The Checks window that Needs you opens drew a second bordered card inside itself, with the word Checks written again.',
    'Each check now sits straight in the window, so there is one frame and one title.',
    'A check’s lines get the width the inner card took, which matters most on a phone.',
    'Inside Money in the Checks card looks as it did.',
  ],
}

export default note
