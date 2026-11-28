import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8795',
  date: '2026-11-28',
  title: 'Messages: a red line over the lists that says Try again now has Retry beside it',
  kind: 'fix',
  highlights: [
    'In Messages, a red line sometimes showed over the lists of who is waiting. It said the app was busy renewing your sign-in and ended Try again, with nothing to press.',
    'The line now has Retry beside it. Press it and the lists read again. The lists stay on the screen the whole time.',
    'With no signal the line offers Retry too, and still reads again by itself when the signal is back.',
    'A reason that Retry cannot mend still shows alone, with What this means beside it.',
  ],
}

export default note
