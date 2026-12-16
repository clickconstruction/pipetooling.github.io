import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9012',
  date: '2026-11-29',
  title: 'The PDF of a paper that waits says who was to sign it',
  kind: 'fix',
  highlights: [
    'Open the PDF on a copy that is out and not signed now names who was to sign, beside the company it is with.',
    'A person’s own paper names a signer only when someone else signs for them.',
    'A signed paper’s PDF is unchanged.',
  ],
}

export default note
