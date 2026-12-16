import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9537',
  date: '2026-12-08',
  title: 'Your bids today: a list that is not kept says why',
  kind: 'fix',
  highlights: [
    'When the app refused to keep a list of bids, the message said only that you lack permission.',
    'It now gives the reason. For example, a list is not kept while someone looks at the app as another person.',
    'The same reason shows on the Dashboard, in the keep window and after a clock out.',
  ],
}

export default note
