import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9710',
  date: '2026-12-11',
  title: 'Dashboard: the Needs you line says when an unsigned change order has stopped a crew',
  kind: 'fix',
  highlights: [
    'The red Needs you line for an unsigned change order now reads “has stopped a crew” once the work it holds was planned to start before today. Before, it still read “is about to stop a crew” (punch list #507).',
    'It reads “is about to stop a crew” while the start day is today or ahead, as before.',
    'When some have stopped a crew and some have not yet, the line says both.',
  ],
}

export default note
