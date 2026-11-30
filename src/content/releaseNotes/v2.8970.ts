import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8970',
  date: '2026-11-29',
  title: 'A link with its key cut off says what to do next',
  kind: 'fix',
  highlights: [
    'A signing link, a bid room link, a submittal link or a quote link with no key now reads “This link is missing its key. Please use the exact link we sent you.”',
    'Those four pages said only “This link is incomplete.” The customer portal already said the fuller line.',
  ],
}

export default note
