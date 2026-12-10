import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9675',
  date: '2026-12-10',
  title: 'GC change orders: the trade and the customer read what an unsigned one holds',
  kind: 'feature',
  highlights: [
    'A trade partner’s look-ahead now says when its work waits on a change order nobody has signed, and tells the crew not to start the added work (punch list #507).',
    'Those words name the added work only. They carry no dollar figure and no other company’s name.',
    'The customer’s change order to sign now says that work waits on their signature, with the day it is planned to start.',
    'Both are in English and Spanish where the page is.',
  ],
}

export default note
