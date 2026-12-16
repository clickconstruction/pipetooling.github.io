import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9085',
  date: '2026-11-30',
  title: 'Agreements: show a signing code again without ending the one just scanned',
  kind: 'fix',
  highlights: [
    'A paper’s line has a new press, Show the code again. It opens the code you made before, and no new link is made.',
    'Before, the only way back to a code was Show the signing link, which ended the link a person had just scanned.',
    'The press is in the tab that made the link, until the paper is signed.',
    'The confirm before a new link now names the paper as well as who it is with. A signed paper’s window no longer draws its code.',
  ],
}

export default note
