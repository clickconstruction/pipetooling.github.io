import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9397',
  date: '2026-12-06',
  title: 'Checklist on a phone: a count stays on one line',
  kind: 'fix',
  highlights: [
    'On a phone, the Checklist’s Dispatch & estimator inboxes line broke its count over two lines: 3 on one and open on the next.',
    'The count now stays on one line. A long name folds onto a second line and the count keeps its place at the right.',
  ],
}

export default note
