import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8969',
  date: '2026-11-29',
  title: 'Edit Bid: a sent day still to come is not read as sent',
  kind: 'fix',
  highlights: [
    'Under Bid Date Sent, a day still to come now reads “This day is still to come.” It read “Sent 0 days ago.”',
    'Today reads “Sent today.”',
    'The follow-up’s details say the same line.',
  ],
}

export default note
