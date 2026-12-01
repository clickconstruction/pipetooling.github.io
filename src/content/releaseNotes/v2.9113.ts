import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9113',
  date: '2026-11-30',
  title: 'Signing: the thank-you page says when no signed copy was emailed',
  kind: 'fix',
  highlights: [
    'After signing, the page said "We emailed you a signed copy" when one went. When none went it said nothing, and the signer was left to wait for it.',
    'It now reads "No copy was emailed to you. Ask the person who gave you this paper for one."',
    'A signer who gave a mobile number and no email reads this, and so does one whose email did not go.',
  ],
}

export default note
