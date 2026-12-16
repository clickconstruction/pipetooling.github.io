import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9216',
  date: '2026-12-02',
  title: 'Release of record: the payment date follows the payment',
  kind: 'fix',
  highlights: [
    'The payment date on a release was set once when the window opened. A payment recorded after that left it on today.',
    'The date now follows the last payment’s own day until you type one.',
    'A date before the day the lien was filed asks you once. Press Keep this date if it is right, and the print and the save open.',
  ],
}

export default note
