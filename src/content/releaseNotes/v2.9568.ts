import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9568',
  date: '2026-12-08',
  title: 'Change orders: the note on a draft from Bids counts its cost lines',
  kind: 'fix',
  highlights: [
    'A change order sent from Bids with cost lines opened in Estimates under a note that said the cost was one net-change line. It was not: every line had come across.',
    'The note now says how many cost lines the draft carries, with the net.',
    'A draft made from cost text alone still says one net-change line, and a $0 draft still says so. The customer never saw this note.',
  ],
}

export default note
