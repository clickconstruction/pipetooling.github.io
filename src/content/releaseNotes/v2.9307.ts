import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9307',
  date: '2026-12-04',
  title: 'Dev seat: the bid read and the HR file read answer short first',
  kind: 'feature',
  highlights: [
    'An agent that reads a bid through the dev seat got every count row and pricing line each time. One reply measured over 60,000 characters.',
    'The bid read now answers the bid, its totals and a count of each list. A person\'s brief and file answer short first too.',
    'Asking with detail brings the whole reply back, as it was. Nothing a key can read or write changes.',
  ],
}

export default note
