import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9051',
  date: '2026-11-30',
  title: 'Agreements: show a signing link as a code to scan, and watch it get opened and signed',
  kind: 'feature',
  highlights: [
    'On Documents → Signatures → Agreements, a paper that waits now has Show the signing link where Copy the signing link was. It makes the link and opens a Signing link window.',
    'The window draws the link as a code. Turn your screen to the person, they point a phone camera at it, and the paper opens on their own phone to sign.',
    'A line under the code says Waiting, then Opened with the time, then Signed by with the name, day and time. It changes by itself while the window is open.',
    'Copy the link is in the same window, for a text. When an email does not go, the Send window draws the link it made as a code too.',
  ],
}

export default note
