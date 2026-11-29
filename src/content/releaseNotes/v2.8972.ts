import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8972',
  date: '2026-11-29',
  title: 'People, Hours: a week with nothing pending says where the rest wait, and each Assign press says whose session it is',
  kind: 'fix',
  highlights: [
    'Under Pending sessions, each row’s Assign press now tells a screen reader whose session it is, with its day and its hours.',
    'The word on the press is the same. A row that has a job reads Change, named the same way.',
    'When the open week has nothing pending and sessions wait in other weeks, the page now says how many, with a press that opens Hours approvals. The count read seven while the lists read none.',
  ],
}

export default note
