import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9250',
  date: '2026-12-02',
  title: 'Signing: a link that no longer works has Español',
  kind: 'fix',
  highlights: [
    'A signer whose link no longer works read the page in English only. The signing code\'s page beside it already had Español.',
    'The page now has Español at its top right. The heading, the sentence, Call the office and Try again turn to Spanish.',
    'English turns them back. The page tells the phone which language it reads in, so a screen reader speaks it right.',
  ],
}

export default note
