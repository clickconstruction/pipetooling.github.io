import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9236',
  date: '2026-12-02',
  title: 'Dev seat: a bid read answers short first',
  kind: 'feature',
  highlights: [
    'An agent reads a bid through the dev seat. One bid read could fill a large part of the agent\'s room, most of it four long lists.',
    'The read now answers the bid, its header, its totals and its versions, with a count of each long list. A list comes whole on asking.',
    'The totals are worked out from every row as before. Nothing a key can read or write changes.',
  ],
}

export default note
