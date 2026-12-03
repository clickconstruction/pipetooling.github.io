import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9278',
  date: '2026-12-03',
  title: 'The clock: Done for the day opens no window on a day with no bid',
  kind: 'fix',
  highlights: [
    'An estimator who ended a break with Done for the day got the Your bids today window even on a day with no bid. It held an empty list and a Keep my list press that did nothing.',
    'Now the window opens only when your day holds a bid. On a day with none, Done for the day ends your break and nothing else happens.',
    'You can still add a bid the app missed on My time, under Your bids today. Clock out is not changed.',
  ],
}

export default note
