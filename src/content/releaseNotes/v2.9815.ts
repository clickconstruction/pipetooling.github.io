import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9815',
  date: '2026-12-15',
  title: 'Job threads keeps the latest list and count',
  kind: 'fix',
  highlights: [
    'In Messages, a slow earlier read can no longer replace the count from the open Job threads tab.',
    'When two refreshes overlap, the latest one controls the list and any Retry message.',
    'If you leave Job threads open overnight, it checks the new day at midnight or when you return.',
  ],
}

export default note
