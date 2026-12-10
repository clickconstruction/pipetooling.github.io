import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9651',
  date: '2026-12-09',
  title: 'Deliveries: a load always says where it goes, and a delivery with no supplier says so',
  kind: 'fix',
  highlights: [
    'On Materials, Deliveries, an estimator who cannot open a load’s job now reads the bid the order came from, so no load is without a place (punch list #502).',
    'A delivery added with nobody named no longer reads as a supply house with no rep. Its row says the delivery names no supplier and opens GC projects, where the supplier is named.',
  ],
}

export default note
