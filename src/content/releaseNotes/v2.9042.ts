import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9042',
  date: '2026-11-30',
  title: 'Needs you: a count that lands after you leave the page is dropped quietly',
  kind: 'fix',
  highlights: [
    'Leave the Dashboard or Quickfill while a Needs you line is still being counted, and the late answer now draws nothing.',
    'Nothing on screen changes. Each line still counts again when you come back to the window.',
    'This ends a rare failure in the checks that run before each update goes out, so updates wait less.',
  ],
}

export default note
