import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9672',
  date: '2026-12-10',
  title: 'GC change orders: the days until a hold stops the crew, Remind the customer and Let it start',
  kind: 'feature',
  highlights: [
    'A change order that holds work now counts the days until it stops the crew, and the count turns red at three days or fewer (punch list #507).',
    'Remind the customer emails a sent change order again, with the day the held work is planned for. The row says the day it was reminded.',
    'Let it start lets held work begin before the signature. It asks why, and keeps the reason and your name with the change order.',
    'The Schedule counts a hold as late once it is three days or fewer from stopping a crew.',
  ],
}

export default note
