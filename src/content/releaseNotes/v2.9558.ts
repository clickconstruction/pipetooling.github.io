import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9558',
  date: '2026-12-08',
  title: 'Estimates: the list says what each change order is for',
  kind: 'feature',
  highlights: [
    'The Estimates list has a new *For* column. A change order names its bid and its job there, and each one is a link (punch list #491).',
    'The bid’s link opens that bid’s list of change orders. The job’s link opens the job.',
    'A change order on no bid and no job reads *not on a bid yet*. Open it and press *Put it on a bid* to give it one.',
    'The column shows only when the list holds a change order. On a phone the same links sit under the customer’s name.',
  ],
}

export default note
