import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9176',
  date: '2026-12-02',
  title: 'A signing code asks for a name first, and for the email after the paper is read',
  kind: 'feature',
  highlights: [
    'Someone who scans a signing code now types a name and reads the paper. The page no longer asks for an email or a mobile before they have seen what they sign.',
    'Where should your signed copy go? is asked on the signing page, under the paper. An email or a mobile is still needed to sign.',
    'The same phone and name come back to the paper they started. Two people can still sign one after the other on one phone.',
    'A person who starts on one phone and finishes on another starts a second paper. The first stays Started in the list.',
  ],
}

export default note
