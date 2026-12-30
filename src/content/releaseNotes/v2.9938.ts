import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9938',
  date: '2026-12-29',
  title: 'See when Astra last checked for bids',
  kind: 'feature',
  highlights: [
    'The Robots row shows worker availability even when collapsed. A missed check shows Overdue after three minutes, even with an empty queue.',
    'Open Robots to see the last check. The automatic pickup setting and the count of eligible bids are separate from worker availability.',
  ],
}

export default note
