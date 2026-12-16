import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9531',
  date: '2026-12-08',
  title: 'The Console: the Sales band shows the won jobs with no supply-house account',
  kind: 'feature',
  highlights: [
    'On The Console, the Sales band now shows how many won jobs still need an account at a supply house, and how many accounts are still to open.',
    'The count is the one Bids, Job accounts shows with every trade picked, so the two pages cannot show different numbers.',
    'If the count cannot be read, the line says so instead of showing none.',
  ],
}

export default note
