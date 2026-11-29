import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8963',
  date: '2026-11-29',
  title: 'Edit Bid on an iPhone: the date boxes fit the window',
  kind: 'fix',
  highlights: [
    'On an iPhone, Bid Due Date, Bid Date Sent and the Schedule’s Start and End no longer run past the right edge of the screen.',
    'The fix in v2.8910 did not hold on an iPhone. This one was measured on an iPhone simulator before it shipped.',
    'Those boxes now look like the type boxes beside them, and each is a fingertip tall on a phone.',
    'The schedule window on a development’s page uses the same Start and End boxes, so it is mended with them.',
  ],
}

export default note
