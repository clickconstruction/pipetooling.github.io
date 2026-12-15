import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9779',
  date: '2026-12-15',
  title: 'Check payments before closing a lien notice',
  kind: 'feature',
  highlights: [
    'A signed unconditional final waiver stops a new lien notice. The mail run flags a tracking number used for two recipients.',
    'Developers can trace deposits and preview a correction to a final bill. A paid closeout keeps the original receipts and sets aside only the selected paper.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
