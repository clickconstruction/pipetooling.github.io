import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8798',
  date: '2026-11-28',
  title: 'On a phone the “new version” pill waits while a task, a thread or an On site sheet is open',
  kind: 'fix',
  highlights: [
    'On a phone the pill that says a new version is ready could cover a task window’s title and its ×, or the last press of a thread or an On site sheet.',
    'The pill now waits while one of those is open. It shows at the bottom of the screen as soon as you close it.',
    'Over other sheets the pill still moves to the top, and at a desk nothing changed.',
  ],
}

export default note
