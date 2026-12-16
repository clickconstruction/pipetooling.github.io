import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9118',
  date: '2026-11-30',
  title: 'Signing link: the window says when the paper is not ready to sign',
  kind: 'fix',
  highlights: [
    'A paper whose blank has no value cannot be signed. The person’s phone says the paper is not ready, and the office’s Signing link window still said Opened, not signed yet.',
    'The window now says Not ready to sign. It names the blank with no value and says where to set it.',
    'It says so before anyone scans, and it says who opened the link and could not sign.',
    'Set the value and the line clears by itself. The person reloads the page on their phone and signs.',
  ],
}

export default note
