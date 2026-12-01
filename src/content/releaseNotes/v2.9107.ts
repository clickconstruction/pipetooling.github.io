import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9107',
  date: '2026-11-30',
  title: 'Agreements: a signed record says when the paper was signed in person',
  kind: 'fix',
  highlights: [
    'A paper signed on our own device, handed over, was kept as signed in person. No screen said so.',
    'Its signed record now reads "Signed in person, on our own device." under who signed and when.',
    'A paper signed on the signer’s own phone or computer reads as before.',
  ],
}

export default note
