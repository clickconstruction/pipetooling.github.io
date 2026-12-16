import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9528',
  date: '2026-12-08',
  title: 'The Lien window: a notice reads the day it was mailed, not the day it was typed in',
  kind: 'fix',
  highlights: [
    'A notice recorded by hand some days after it went out read *sent* on the day of the typing, in the Lien window and on the job’s History.',
    'It now reads the day the record says it was mailed. The affidavit’s *opens* day follows the same day.',
    'A notice recorded the day it went out reads as before, and the Lien desk already read the mailed day.',
  ],
}

export default note
