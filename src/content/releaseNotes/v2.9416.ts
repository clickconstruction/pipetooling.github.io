import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9416',
  date: '2026-12-06',
  title: 'Documents you uploaded: the line is right after a send',
  kind: 'fix',
  highlights: [
    'After a paper was made from an uploaded document, its line still read Ready to send until the page was loaded again.',
    'The line now reads again when the send window closes, and says how many papers are out.',
    'This holds when the email did not go and the window was closed by hand: the paper is made, so the lists show it.',
  ],
}

export default note
