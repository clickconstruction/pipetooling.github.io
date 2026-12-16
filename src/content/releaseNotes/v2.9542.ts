import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9542',
  date: '2026-12-08',
  title: 'Permits: the robot’s read misses a builder’s pay only when we know the builder',
  kind: 'fix',
  highlights: [
    'Could not find no longer says How they pay on every card that names a builder. Most of those builders were never a customer.',
    'It says it only for a builder who is a customer of ours, or one we have a bid with. For them a missing payment is worth knowing.',
    'The change shows after the next morning’s run.',
  ],
}

export default note
