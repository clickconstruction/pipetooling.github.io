import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9673',
  date: '2026-12-10',
  title: 'GC change orders: Escape closes the ticks, not the whole window',
  kind: 'fix',
  highlights: [
    'On a change order’s row, pressing the held lines and then Escape now closes the ticks alone. Before, the whole Change orders window closed (punch list #507).',
    'The first tick takes the keyboard when the ticks open, so Space ticks it right away.',
  ],
}

export default note
