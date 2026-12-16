import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9271',
  date: '2026-12-03',
  title: 'Lien board: a recorded call to counsel can be taken back',
  kind: 'feature',
  highlights: [
    'The line under Lien in place now ends with Show › when a call to counsel is on record. It lists each called lien with the day of the call and who recorded it.',
    'Take the call back on a lien puts it back in To do with Call counsel ›. Nothing is filed, and the lien is not changed in any other way.',
    'The office takes a call back. Anyone else can open the list and read it.',
  ],
}

export default note
