import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9751',
  date: '2026-12-14',
  title: 'Retry the inventory update after a delivery is saved',
  kind: 'fix',
  highlights: [
    'If the parts from a whole order do not reach Unsorted, the person who took the delivery can press Retry inventory. The arrival and ticket stay saved.',
    'Find unfinished orders on the Job Mode card or above Materials → Deliveries, even the next day.',
    'If the office already added the parts from a bill, leave them alone. Ask the office to check older loads that have no retry button.',
  ],
}

export default note
