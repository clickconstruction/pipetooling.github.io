import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9364',
  date: '2026-12-05',
  title: 'Lien window: Go to the affidavit shows what holds the paper',
  kind: 'fix',
  highlights: [
    'On a paper held by its checks, the blue press Go to the affidavit did nothing you could see.',
    'It now scrolls to the first check that is not met and lights it.',
    'On a paper that is ready it still lands on the paper’s own buttons.',
  ],
}

export default note
