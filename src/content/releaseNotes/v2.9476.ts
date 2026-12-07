import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9476',
  date: '2026-12-07',
  title: 'Your bids today: a bid you only opened stays off the list once you take it off',
  kind: 'fix',
  highlights: [
    'A bid you opened without changing it can be kept on the day’s list. Taking it off later looked right, but the bid was back on the list the next time the page loaded.',
    'Now Take off holds after Keep my list and after Complete clock out. The bid reads under Opened, nothing changed, with Add.',
    'People, Hours stops drawing that bid’s label on the day’s sessions once it is off.',
  ],
}

export default note
