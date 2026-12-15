import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9792',
  date: '2026-12-15',
  title: 'Copy a First looks request by hand if the browser blocks copying',
  kind: 'fix',
  roles: ['master_technician', 'dev'],
  highlights: [
    'Use “Copy message with link” for the full request or “Copy the link” for the URL alone.',
    'Wait for “Copying…” to finish before copying again or making a link. First looks sends nothing. Test links stay unassigned.',
    'If copying fails, the exact text appears under the buttons. Select it and copy it by hand or try again.',
    'If a new link fails, a warning by “Make a link” identifies the previous link. Your label stays in place for another try.',
  ],
}

export default note
