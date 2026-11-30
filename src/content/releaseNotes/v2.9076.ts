import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9076',
  date: '2026-11-30',
  title: 'Sent copies on a phone: a long file name no longer slides the page',
  kind: 'fix',
  highlights: [
    'On a phone, a sent copy with a very long file name made the whole Sent copies page slide sideways.',
    'A long file name is now cut with three dots inside its press, and the list stays as wide as the screen.',
    'The same list on a job’s Documents tab is mended too.',
  ],
}

export default note
