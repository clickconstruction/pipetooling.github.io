import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9272',
  date: '2026-12-02',
  title: 'Permits skim: Undo and the pass reasons stay in reach',
  kind: 'fix',
  highlights: [
    'On a computer, the dark bar that follows an answer on the skim now stays at the foot of the window. Before, on a short screen its reasons and Undo sat below the fold.',
    'The "A new version is ready" pill waits while that bar is up, so it no longer lies over the pass reasons. It shows again once the answer is written or taken back.',
  ],
}

export default note
