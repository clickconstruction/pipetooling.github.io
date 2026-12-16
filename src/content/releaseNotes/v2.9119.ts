import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9119',
  date: '2026-11-30',
  title: 'Send for signature: the two presses stay in view, and the window says a code needs no email',
  kind: 'fix',
  highlights: [
    'Show a code to scan and Send email sat under the whole email preview. On a smaller screen you had to scroll to the end to find them.',
    'They now stay at the foot of the window while the form scrolls. A refusal shows there too, beside the press.',
    'Under Signer email the window says "Leave it empty to show a code to someone on file."',
    'After Show a code to scan, the site’s line reads "Kept with the paper." It no longer says Send email was pressed.',
  ],
}

export default note
