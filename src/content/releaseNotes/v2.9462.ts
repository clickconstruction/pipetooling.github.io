import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9462',
  date: '2026-12-07',
  title: 'Lien window: a test job the Lien desk hides has no desk door on Retainage',
  kind: 'fix',
  highlights: [
    'On a ZZ test job, the Retainage tab offered Open it on the Lien desk. The desk leaves test jobs out, so it sent you back to the window.',
    'Now the tab draws that door only for a job the desk will show you.',
  ],
}

export default note
