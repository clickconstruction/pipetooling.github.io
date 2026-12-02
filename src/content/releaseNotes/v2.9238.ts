import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9238',
  date: '2026-12-02',
  title: 'Release of record: a saved release takes the record’s facts, and says when to print again',
  kind: 'fix',
  highlights: [
    'A saved release kept the owner and the legal description it was saved with, even after they were fixed.',
    'The paper now lists each fact the record gives differently. One press, like Use 2 facts from the record, takes them.',
    'A line says when the paper changed after it was printed, and to print it again before the notary signs.',
    'Both stop once the county records the release.',
  ],
}

export default note
