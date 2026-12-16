import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9466',
  date: '2026-12-07',
  title: 'Lien window: no press to the Lien desk on a test job the desk leaves out',
  kind: 'fix',
  highlights: [
    'On a ZZ test job, the Lien window offered Open it on the Lien desk. The desk leaves test jobs out, so the press closed the window and showed nothing.',
    'Now the window draws no desk press on such a job and says why. A dev who switched test jobs on keeps the press.',
  ],
}

export default note
