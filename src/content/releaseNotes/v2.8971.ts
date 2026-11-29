import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8971',
  date: '2026-11-29',
  title: 'Tell the dev: the box takes the cursor and closes on Escape',
  kind: 'fix',
  highlights: [
    'At a desk, opening Tell the dev puts the cursor in the note’s box, so you can type at once.',
    'Escape closes the box. The words you typed are still there when you open it again.',
    'Closing the box puts the cursor back on the press that opened it, and its Close is larger.',
  ],
}

export default note
