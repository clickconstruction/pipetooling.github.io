import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9688',
  date: '2026-12-10',
  title: 'Parts Book: a deleted part leaves the list at once',
  kind: 'fix',
  highlights: [
    'Deleting a part in the Parts Book left its row in the list until the page was read again. The list is now read again right after the delete (finding 1089, punch list #503).',
    'Nothing else about a part or its prices changes.',
  ],
}

export default note
