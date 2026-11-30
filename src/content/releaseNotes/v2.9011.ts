import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9011',
  date: '2026-11-29',
  title: 'The proof packet: a client’s copy leaves the signer’s network address off, and three more mends',
  kind: 'fix',
  highlights: [
    'A signed paper in a downloaded proof packet no longer prints the signer’s network address. Your own record of the paper still shows it.',
    'A signed form’s page says nothing of how it was signed. The packet’s list now says it beside that company.',
    'Every page of the packet carries the packet’s own page number. Before, each attached copy said Page 1 of 1.',
    'Sent copies says a saved file was made for someone, not sent to them.',
  ],
}

export default note
