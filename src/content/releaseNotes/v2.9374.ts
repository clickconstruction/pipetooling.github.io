import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9374',
  date: '2026-12-05',
  title: 'Checklist on a phone: the open tab is in view, clear of the page’s name',
  kind: 'fix',
  highlights: [
    'On a phone the Checklist could open with its lit tab hidden under the page’s name at the right of the row. Nothing said which tab was open.',
    'The row of tabs now slides so the open tab is seen whole, when the page opens and each time you pick a tab.',
  ],
}

export default note
