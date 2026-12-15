import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9810',
  date: '2026-12-15',
  title: 'Check work dates and mailed copies before swearing a lien',
  kind: 'feature',
  highlights: [
    'Filed affidavits show the filing and copy status. A leftover draft no longer sends them back for filing.',
    'Check each envelope against its receipt. A duplicate tracking number needs correction, and a return to sender stays separate from delivery.',
    'Review the scope, dates, job share and mailed notices together. If evidence changes, compare it again before approval or printing.',
  ],
}
export default note
