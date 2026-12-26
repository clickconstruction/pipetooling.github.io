import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9771',
  date: '2026-12-15',
  title: 'Preview each courtesy text on the Lien desk',
  kind: 'fix',
  highlights: [
    'Preview texts shows a separate message for each person who can receive a text.',
    'The owner’s preview shows the written permission requirement without the contractor’s payment link.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
