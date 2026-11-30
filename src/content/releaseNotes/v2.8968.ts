import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8968',
  date: '2026-11-29',
  title: 'The Contract library keeps every wording a paper has had',
  kind: 'fix',
  highlights: [
    'Saving a paper in the Contract library now keeps the wording it replaced. Until now that was true for a customer’s paper alone, and a staff paper’s or a sub’s paper’s earlier wording was gone after Save.',
    'Each paper already in the library gets a first record of what it says today. A deleted paper’s wording is kept too.',
    'Nothing looks different yet. A page that shows a paper’s earlier wording and every copy sent is the next step.',
  ],
}

export default note
