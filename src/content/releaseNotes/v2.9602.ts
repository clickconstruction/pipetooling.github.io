import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9602',
  date: '2026-12-09',
  title: 'Change orders: Put it on a bid finds a bid by its printed number',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'On a change order that names no bid, the search under "Which bid is this change order for?" found a bid by 651 and found nothing for BP651, the number as its own rows print it.',
    'The search now reads the number with its trade letters, so BP651, bp 651 and 651 all find the bid.',
    'A number typed with its letters lists that trade\'s bid alone. Another trade\'s bid with the same number is left out.',
  ],
}

export default note
