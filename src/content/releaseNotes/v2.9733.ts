import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9733',
  date: '2026-12-13',
  title: 'Messages: a text with the short estimate link opens its estimate',
  kind: 'fix',
  highlights: [
    'A text that carried an estimate’s short link now shows Open estimate #N under its words on the thread. A press leaves the thread and opens that estimate. Before, only a text with the long link showed it (punch list #512).',
    'The button shows while that link still works. A text whose link has run out shows none.',
    'A text with the long link shows its button as before.',
  ],
}

export default note
