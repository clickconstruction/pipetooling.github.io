import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9519',
  date: '2026-12-07',
  title: 'People → Contracts: Unassign names and counts every paper it clears',
  kind: 'fix',
  highlights: [
    'Unassign on a packet named one paper in its window while two were cleared. A form’s empty copy went beside the paper of words and was named nowhere.',
    'The window now names every paper that goes, and says which go with their words.',
    'The button and the message after it count every paper that was cleared.',
  ],
}

export default note
