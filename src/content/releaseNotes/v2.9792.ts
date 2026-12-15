import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9792',
  date: '2026-12-15',
  title: 'Copy a First looks request by hand if the browser blocks copying',
  kind: 'fix',
  roles: ['master_technician', 'dev'],
  highlights: [
    'Use “Copy message with link” for the full request or “Copy the link” for the URL alone.',
    'While you see “Copying…”, the page waits for the copy to finish before you can copy again or make a new link.',
    'If copying fails, the exact text appears under the buttons. Select it and copy it by hand or try again.',
    'First looks sends nothing. Test links stay unassigned.',
  ],
}

export default note
