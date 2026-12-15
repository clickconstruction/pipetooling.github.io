import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9791',
  date: '2026-12-15',
  title: 'Check whose turn it is after saving a sent email',
  kind: 'fix',
  highlights: [
    'Find my sent mail now confirms the save with “Saved to the job.”',
    'If the person wrote again after your reply, the thread still shows Our move.',
    'If your reply came last, the thread shows Their move.',
  ],
}

export default note
