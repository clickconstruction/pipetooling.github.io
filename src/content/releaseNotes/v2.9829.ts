import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9829',
  date: '2026-12-16',
  title: 'Download an estimate before sending it',
  kind: 'fix',
  highlights: [
    'Choose a customer and press Download PDF beside Draft. The file includes your latest edits. The estimate stays in Draft and no email or text goes out.',
    'If the mail service rejects the sending key, the message now tells you to contact an administrator and leave the customer’s address alone.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
