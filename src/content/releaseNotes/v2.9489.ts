import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9489',
  date: '2026-12-07',
  title: 'Clock: the green sent line leaves once the clock has moved on',
  kind: 'fix',
  highlights: [
    'The green line under the clock, like Clock in 7:58 AM · sent ✓, stayed for the rest of the day.',
    'It now leaves once you are off the clock, or once a later clock in or clock out has gone through, from any phone or the office.',
    'A line that is waiting to send, or could not be sent, stays as it was.',
  ],
}

export default note
