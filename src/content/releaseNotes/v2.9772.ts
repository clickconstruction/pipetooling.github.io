import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9772',
  date: '2026-12-15',
  title: 'Retry a training lesson save without answering again',
  kind: 'fix',
  highlights: [
    'Your lesson gets a tick and counts toward the final check once it saves.',
    'Keep the course open until you see the tick. If saving fails, Retry save uses the same answers.',
    'With a choice in focus, press 1, 2, 3 or 4 to move focus from top to bottom. Space answers. Arrow keys answer immediately.',
    'After a wrong answer, use the keyboard to press Try again. Focus returns to the first choice after the shuffle.',
  ],
}

export default note
