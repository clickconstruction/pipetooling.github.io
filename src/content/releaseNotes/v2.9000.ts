import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9000',
  date: '2026-11-29',
  title: 'Bids pricing: a price that lands after you leave the tab is dropped quietly',
  kind: 'fix',
  highlights: [
    'Leave a bid’s Pricing tab while a percent row’s price is still being written, and the late answer now draws nothing.',
    'Nothing on screen changes. A row that follows its rule still shows its mark for a moment.',
    'This ends a rare failure in the checks that run before each update goes out, so updates wait less.',
  ],
}

export default note
