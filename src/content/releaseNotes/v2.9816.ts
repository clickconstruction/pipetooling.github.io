import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9816',
  date: '2026-12-15',
  title: 'See how to close a pay terms request',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'Quickfill and Checklist Review now explain how to add a note and close the request after saving the calendar.',
    'Teams Inbox explains that Dispatch tries to add the note and close the request for you.',
  ],
}

export default note
