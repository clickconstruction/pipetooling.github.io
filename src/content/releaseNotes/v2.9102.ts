import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9102',
  date: '2026-11-30',
  title: 'Send for signature: the code window says how to show the same code again',
  kind: 'fix',
  highlights: [
    'After Show a code to scan, the foot of the code window said the code was gone once you closed it, and to press Show the signing link for a new one. A new link ends the one a person is scanning.',
    'The foot now says to press Show the code again on the paper’s line in Agreements. The same code opens and no new link is made.',
    'Two help guides say the same.',
  ],
}

export default note
