import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9373',
  date: '2026-12-05',
  title: 'Calendar on a phone: the page fits, and an Upcoming row reads across',
  kind: 'fix',
  highlights: [
    'The Calendar was a little wider than a phone, so the whole page slid sideways. The month’s name no longer asks for more room than the screen has.',
    'An Upcoming row puts its date on a line of its own on a phone. A long name reads across the row and no longer stands one word a line.',
    'A bid’s status at the end of an Upcoming row stays on one line.',
  ],
}

export default note
