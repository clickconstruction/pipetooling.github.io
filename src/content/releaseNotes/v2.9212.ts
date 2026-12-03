import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9212',
  date: '2026-12-02',
  title: 'Hours: the time off the clock between two sessions is drawn as a line',
  kind: 'feature',
  highlights: [
    'People, Hours now draws a quiet line between two sessions of a person\'s day: off the clock 12:00 PM to 12:30 PM · 30 min.',
    'The line is drawn for any time away of a minute or more, whether the person pressed Break or clocked out and in. A change of focus leaves no gap, so it draws no line.',
    'The My Time day editor says the same words on the strip between two groups of sessions, in place of Off clock and a number of hours.',
  ],
}

export default note
