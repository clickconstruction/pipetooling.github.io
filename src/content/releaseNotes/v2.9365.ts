import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9365',
  date: '2026-12-05',
  title: 'Hours: the time off the clock reads a length that agrees with its two times',
  kind: 'fix',
  highlights: [
    'The line between two sessions, off the clock 11:33 PM to 11:35 PM, now reads 2 min. It read 1 min when the gap was 90 seconds long.',
    'The length is counted between the two times the line shows. It was rounded from the seconds, which the times leave out.',
    'People, Hours and the My Time day view both read the same line. No time is stored or paid differently.',
  ],
}

export default note
