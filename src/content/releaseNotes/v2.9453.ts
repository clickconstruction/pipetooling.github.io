import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9453',
  date: '2026-12-07',
  title: 'Calendar: Escape closes a day’s window',
  kind: 'fix',
  highlights: [
    'On the Calendar, a day’s window closed only with its Close press.',
    'Now the Escape key closes it too. On a phone, the day you picked under the month stays picked.',
  ],
}

export default note
