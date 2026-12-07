import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9460',
  date: '2026-12-07',
  title: 'Hire form on a phone: Cancel and Hire stay together under the reason',
  kind: 'fix',
  highlights: [
    'On a phone, a short reason for a grey Hire shared its line with Cancel, and Hire dropped alone to the next line.',
    'Now the reason takes a line of its own, and Cancel and Hire sit together under it.',
  ],
}

export default note
