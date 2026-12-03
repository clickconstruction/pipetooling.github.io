import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9246',
  date: '2026-12-02',
  title: 'Lien desk: a pressed bin lists its own rows and no GC’s stack from another bin',
  kind: 'fix',
  highlights: [
    'Pressing Sent on the Board could list a GC’s Print and mail stack beside the sent notices, so the bin counted 2 and the list showed 3 rows.',
    'A GC’s stack now shows only with the bin that holds its notices: Approved · to sign or Approved · to print.',
    'The red line on the first tile follows the same rule.',
  ],
}

export default note
