import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9396',
  date: '2026-12-06',
  title: 'Jobs on a phone: the open tab is whole',
  kind: 'fix',
  highlights: [
    'On a phone, Jobs opened with the Pipeline tab’s blue box cut off at the right, beside the page’s name.',
    'The row of tabs now slides by itself so the open tab is seen whole, when the page opens and when you change tabs.',
    'A row that already shows its open tab does not move. A computer’s row is unchanged.',
  ],
}

export default note
