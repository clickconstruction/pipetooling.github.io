import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9391',
  date: '2026-12-06',
  title: 'Phone on its side: the search row stays clear of the notch',
  kind: 'fix',
  highlights: [
    'With a notched phone turned on its side, the search row that opens over the top bar still ran from edge to edge. Its field or its Back press could sit behind the notch.',
    'The search row now keeps clear of the notch on both sides, as the top bar under it does.',
    'Nothing moves with the phone upright, or at a desk.',
  ],
}

export default note
