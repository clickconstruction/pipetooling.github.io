import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9850',
  date: '2026-12-17',
  title: 'An open bid in AI mode fits a phone and closes one way',
  kind: 'fix',
  highlights: [
    'On a phone, Counts and Labor now fit the screen. Both sides were cut off before.',
    'Escape closes the open bid even after you press an empty area. If you were typing, the first press only leaves the field.',
    'The Tell the dev button no longer hides the last sheets in the list or the last lines of a tab. Scroll down and they stand above it.',
    'Back to board is the one way back, and the plan links stay together on the left. In Human mode each tab keeps its own ×.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
