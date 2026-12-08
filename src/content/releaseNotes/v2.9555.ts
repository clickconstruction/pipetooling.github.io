import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9555',
  date: '2026-12-08',
  title: 'Change orders: a line on a job remembers its change order',
  kind: 'infra',
  highlights: [
    'When a signed change order is put on a job, each line it adds to Specific Work now remembers which change order it came from (punch list #491).',
    'Nothing on a screen changes yet. This is what lets the list of a contract’s change orders say *Billed* and offer *Bill it*, which come next.',
    'A line put on a job before today remembers nothing, and the app does not guess backwards.',
  ],
}

export default note
