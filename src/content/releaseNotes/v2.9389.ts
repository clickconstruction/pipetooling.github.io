import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9389',
  date: '2026-12-06',
  title: 'Schedule on a phone: a long name no longer cuts the status',
  kind: 'fix',
  highlights: [
    'On the Schedule’s Day on a phone, a person or company with a long name pushed the status at the end of its row off the screen. Free read as one letter.',
    'The status is now always whole. A name too long for its row goes to a second line.',
    'The plus and reorder presses stay at the end of the row, as before.',
  ],
}

export default note
