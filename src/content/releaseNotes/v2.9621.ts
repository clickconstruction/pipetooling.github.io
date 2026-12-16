import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9621',
  date: '2026-12-09',
  title: 'A change order’s page says why its contract is blank',
  kind: 'fix',
  highlights: [
    'On a change order’s page, This contract left Contract and Now blank when the bid had no agreed price and no bid value. Nothing said why.',
    'A quiet line under the sum now reads: The bid has no bid value yet.',
    'Open the bid beside it goes to the bid, where the value is kept.',
  ],
}

export default note
