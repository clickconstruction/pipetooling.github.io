import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9301',
  date: '2026-12-03',
  title: 'Liens: a county’s name is said once',
  kind: 'fix',
  highlights: [
    'A county typed with the word, like Hays County, no longer reads Hays County County in the Lien window, on the Lien desk or on a card.',
    'The lien affidavit, the release of record and the served copy print the county once, and the county line reads COUNTY OF HAYS.',
    'A county typed without the word reads as it always did.',
  ],
}

export default note
