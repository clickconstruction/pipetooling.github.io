import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9355',
  date: '2026-12-04',
  title: 'Hours: the day view reads the company’s clock on every device',
  kind: 'fix',
  highlights: [
    'The day view at the top of People → Hours now draws each clock in and clock out in the company’s time, as the Clock sessions table under it does.',
    'The windows opened from it read the same clock: the day’s audit, the unassigned hours and the map of who is clocked in.',
    'The same strip on the Dashboard, and My Team’s list of the day’s sessions, read it too.',
  ],
}

export default note
