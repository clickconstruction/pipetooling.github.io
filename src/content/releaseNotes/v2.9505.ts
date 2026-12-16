import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9505',
  date: '2026-12-07',
  title: 'Liens: a drafted affidavit reads Send for approval, in the Lien window and on History',
  kind: 'fix',
  highlights: [
    'The Lien window read Draft the affidavit over a paper that was already drafted, while the Lien desk said Send for approval. It now reads Send the affidavit for approval once a draft is saved.',
    'With nothing drafted yet it still reads Draft the affidavit.',
    'The job window’s History tab now names the same step as the Lien window. It read File the affidavit at every step.',
  ],
}

export default note
