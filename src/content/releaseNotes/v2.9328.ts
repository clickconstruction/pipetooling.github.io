import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9328',
  date: '2026-12-04',
  title: 'The Console: the Build band shows the time cards to approve',
  kind: 'feature',
  highlights: [
    'On The Console, the Build band now shows how many clock sessions wait on approval, how long the oldest has waited and how many people they are from.',
    'The count is the one the Dashboard works out, so the two cannot show different numbers.',
  ],
}

export default note
