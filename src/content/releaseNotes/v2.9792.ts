import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9792',
  date: '2026-12-15',
  title: 'Choose what to copy on First looks',
  kind: 'fix',
  roles: ['master_technician', 'dev'],
  highlights: [
    'Use “Copy message with link” for the full request or “Copy the link” for the URL alone.',
    "First looks sends nothing. Paste what you copied into the person's thread and send it there.",
  ],
}

export default note
