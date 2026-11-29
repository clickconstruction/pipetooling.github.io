import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8878',
  date: '2026-11-29',
  title: 'New task: a people read that fails says why and offers Retry',
  kind: 'fix',
  highlights: [
    'When the New task window cannot load the people, it now says why under For. Before, it showed no faces and its list read No matches.',
    'With no connection it offers Retry. It also loads again by itself when the signal is back.',
    'People the window already loaded stay in place when a later load fails.',
    'While the people are loading, the list under Someone else says Loading people.',
  ],
}

export default note
