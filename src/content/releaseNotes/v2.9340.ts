import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9340',
  date: '2026-12-04',
  title: 'The Console: the Build band shows the submittals nobody has opened',
  kind: 'feature',
  highlights: [
    'On The Console, the Build band now shows how many shared submittals nobody has opened in three days or more, and how long ago the oldest was shared.',
    'The count is the one the Dashboard works out, so the two cannot show different numbers.',
    'If the count cannot be read, the line says so instead of showing none.',
  ],
}

export default note
