import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9681',
  date: '2026-12-10',
  title: 'A guide opens at its top',
  kind: 'fix',
  highlights: [
    'A guide opened from far down the list, or from a link far down another guide, now starts at its top. Before, the page stayed where you had scrolled and you began partway down the new guide.',
    'A link to a heading still goes to the heading.',
    'This follows finding 1091, the mend for links to a heading of another guide.',
  ],
}

export default note
