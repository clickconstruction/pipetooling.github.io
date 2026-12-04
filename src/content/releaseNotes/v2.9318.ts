import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9318',
  date: '2026-12-04',
  title: 'Contract library: a save never writes over another save unseen',
  kind: 'feature',
  highlights: [
    'Save on a paper’s Edit form reads the paper first. If someone saved it again after you opened it, your save is held and nothing is written.',
    'The form keeps your words and shows both sets of changes. Save mine over that save writes yours, and the other save’s words stay in the paper’s history.',
    'Keep mine as a copy opens a new paper on your words and leaves the first paper as it is.',
    'A save with no signal keeps the form and your words, says so, and offers Retry. It never saves again by itself.',
  ],
}

export default note
