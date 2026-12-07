import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9481',
  date: '2026-12-07',
  title: 'Clock bar: the running time leaves out a session the office rejected',
  kind: 'fix',
  highlights: [
    'The time beside Clock Out added in a session from today that the office had rejected or taken back.',
    'It now counts only the time that stands, and agrees with Today in the Dashboard’s Currently In list.',
  ],
}

export default note
