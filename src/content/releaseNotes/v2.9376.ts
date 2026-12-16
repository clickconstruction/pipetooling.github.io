import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9376',
  date: '2026-12-05',
  title: 'Customers: a list that did not load offers Retry',
  kind: 'fix',
  highlights: [
    'When the Customers list did not load, the whole page was one red line. It said Try again and gave nothing to press.',
    'The line now has a Retry press where a second try can help. It reads the list again, with no reload.',
    'A lost signal reads again by itself when the signal comes back.',
  ],
}

export default note
