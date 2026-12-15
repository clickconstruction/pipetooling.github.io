import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9782',
  date: '2026-12-15',
  title: 'Keep order names private when retrying a delivery',
  kind: 'fix',
  highlights: [
    'Find a saved delivery by job and arrival time in Job Mode or Materials → Deliveries.',
    'Inventory messages leave out the order name. They still tell you how many lines landed in Unsorted or if an earlier load already added the parts.',
  ],
}

export default note
