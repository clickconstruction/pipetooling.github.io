import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9413',
  date: '2026-12-06',
  title: 'Lien desk: a lien recorded by hand shows its copies owed',
  kind: 'fix',
  highlights: [
    'A lien recorded by hand with Already filed, record it, now shows on the Lien desk with its copies owed.',
    'Before, a job with no desk paper of its own was left off, so the five days to serve showed only in the job\'s own Lien window.',
    'Such a lien now reaches Filed · copies to mail on the Board and its row in To do.',
    'No lien on file today changes: each is already on the desk with its copies served.',
  ],
}

export default note
