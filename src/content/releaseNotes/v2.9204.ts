import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9204',
  date: '2026-12-02',
  title: "Signed record: the name typed on the code's page shows beside the signature when they differ",
  kind: 'fix',
  highlights: [
    "Someone who signs off a signing code types a name on the code's page, then types a name as the signature. The two can differ.",
    "A signed paper's record used to show the signature's name alone. Now it also shows the other one, after Typed on the signing code's page, beside Signed as.",
    'The extra name shows only for a paper off a signing code, and only when the two names differ. The Agreements row is unchanged.',
  ],
}

export default note
