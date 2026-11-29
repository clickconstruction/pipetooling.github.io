import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8820',
  date: '2026-11-28',
  title: 'Messages on a phone: picking Text no longer leaves the send press under the foot of the screen',
  kind: 'fix',
  highlights: [
    'In a thread on a phone, picking Text makes the reply box taller. The send press could end up under the foot of the screen.',
    'The thread now brings the foot of the box up after you pick Text, Email, Note or Call. The send press shows without a scroll.',
    'Nothing moves when the whole box already shows, and nothing changes at a desk.',
  ],
}

export default note
