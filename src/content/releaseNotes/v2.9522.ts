import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9522',
  date: '2026-12-08',
  title: 'Liens: the Lien window reads Send for approval over a drafted affidavit',
  kind: 'fix',
  highlights: [
    'An affidavit drafted on the Lien desk and not yet sent read Send the affidavit for approval on the desk and on History.',
    'The Lien window opened from the Board still read Draft the affidavit. Now it reads the same step as the other two.',
    'Nothing is written differently. Only the words of the window’s next step change.',
  ],
}

export default note
