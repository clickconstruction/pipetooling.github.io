import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9793',
  date: '2026-12-15',
  title: 'Archive a named document on an HR file',
  kind: 'feature',
  highlights: [
    'Open a named document in People, then choose Archive. The document moves to Archived and leaves the active count.',
    'You can still read it and follow its evidence link. Choose Restore to edit it again.',
  ],
  roles: ['dev'],
}

export default note
