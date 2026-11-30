import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8984',
  date: '2026-11-29',
  title: 'People → Contracts: a signed paper is kept and can no longer be deleted',
  kind: 'fix',
  highlights: [
    'A signed paper no longer has Delete on People → Contracts. Its menu says the paper is kept.',
    'A paper never sent, and one that waits for a signature, are deleted as before.',
    'Before a waiting paper is deleted, the window says its signing link will stop working.',
  ],
}

export default note
