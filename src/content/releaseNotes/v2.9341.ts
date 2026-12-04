import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9341',
  date: '2026-12-04',
  title: 'The Console: the Collect band shows the returned checks to answer',
  kind: 'feature',
  highlights: [
    'On The Console, the Collect band now shows how many checks that came back still have an open case, and how long the oldest has waited.',
    'The count is the one the Dashboard and Accounts receivable work from, so the pages cannot show different numbers.',
    'If the count cannot be read, the line says so instead of showing none.',
  ],
}

export default note
