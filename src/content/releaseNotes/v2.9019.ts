import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9019',
  date: '2026-11-29',
  title: 'Search: rows hidden on this device are named under the rows that show',
  kind: 'fix',
  highlights: [
    'When a search shows some rows and also matches ZZ test rows this device hides, a line under the rows now says so, with Show ZZ test jobs beside it.',
    'It used to say this only when nothing at all was shown, so a hidden job looked like a job that is not there.',
    'After Show ZZ test jobs the cursor goes back to the search box, so the arrow keys walk the new rows.',
  ],
}

export default note
