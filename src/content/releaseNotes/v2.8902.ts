import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8902',
  date: '2026-11-29',
  title: 'Messages on a phone: opening Quick replies keeps the send press in view',
  kind: 'fix',
  highlights: [
    'On a phone, opening Quick replies in a thread now brings the send press up with it. Before, with the keyboard down, the press slid under the foot of the screen.',
    'The thread follows once more when the quick reply lines finish loading.',
    'Typing, or folding Quick replies away, moves nothing.',
  ],
}

export default note
