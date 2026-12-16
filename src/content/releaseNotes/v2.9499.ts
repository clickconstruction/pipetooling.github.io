import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9499',
  date: '2026-12-07',
  title: 'Bids: a robot’s closed copy says why its tabs are empty',
  kind: 'fix',
  highlights: [
    'Open a robot’s own bid before your bid is sent and a line above its tabs now reads The robot’s copy is closed for now.',
    'The line names the bid the copy was made from, and says what opens it: that bid is sent, or a best effort is recorded on its Cover Letter.',
    'Nothing else changes. The copy’s counts, prices and notes were already closed, and its tabs drew empty with no words.',
  ],
}

export default note
