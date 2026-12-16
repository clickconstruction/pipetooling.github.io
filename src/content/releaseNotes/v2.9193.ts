import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9193',
  date: '2026-12-02',
  title: 'Signing code: the page in Español is read aloud as Spanish',
  kind: 'fix',
  highlights: [
    'A signing code\'s page turned its words to Spanish and still told the phone it was in English. A screen reader then read Spanish words with English sounds.',
    'The page now says which language it reads in, and says English again when you press English or leave the page.',
  ],
}

export default note
