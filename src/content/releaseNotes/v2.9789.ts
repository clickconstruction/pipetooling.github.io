import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9789',
  date: '2026-12-15',
  title: 'Retry an incomplete file search',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'When Drive cannot finish a search, Find a file says Search incomplete. Press Retry to search again with the same words.',
    'You can still open matches from our index. Older results drop away as soon as you change the search.',
  ],
}

export default note
