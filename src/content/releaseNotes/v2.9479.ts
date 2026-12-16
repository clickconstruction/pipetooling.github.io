import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9479',
  date: '2026-12-07',
  title: 'Your bids today: taking every bid off the list can be kept',
  kind: 'fix',
  highlights: [
    'With every kept bid taken off, Keep my list went grey. The take-off could not be saved, and the bids were back on the list at the next load.',
    'Now the press stays alive and reads Keep my list · no bids. Pressing it keeps the empty list.',
    'The same holds in the window Job Mode and Done for the day open for the list.',
  ],
}

export default note
