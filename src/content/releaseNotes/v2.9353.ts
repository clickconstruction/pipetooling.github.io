import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9353',
  date: '2026-12-04',
  title: 'Hours: a session’s times read the company’s clock on every device',
  kind: 'fix',
  highlights: [
    'On People → Hours a session’s clock in and clock out now read the company’s time, the same clock as the off the clock line beside them.',
    'On a device in another time zone the two used to read an hour or more apart.',
    'The Dashboard’s My Team list and the stamp of who approved a session read the company’s time too.',
  ],
}

export default note
