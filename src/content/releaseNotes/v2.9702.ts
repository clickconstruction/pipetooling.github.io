import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9702',
  date: '2026-12-10',
  title: 'Job Mode: the Inbox lists every job you are on, with what is new',
  kind: 'feature',
  highlights: [
    'The phone’s Inbox tab has a new section, My jobs. It lists every job you are on with its newest note.',
    'Each job counts the notes that are new to you since you last looked. Your own notes never count.',
    'Tap a job to open its window. The count goes away, on the Inbox and on the Job Mode card’s Job updates row.',
    'Nothing changes about who may read a note. A job you are not on never lists.',
  ],
}

export default note
