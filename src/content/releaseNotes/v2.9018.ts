import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9018',
  date: '2026-11-29',
  title: 'Tell the dev on a small laptop: the note says Desk, and the cursor is in the box',
  kind: 'fix',
  highlights: [
    'On a screen about 1024 wide the header folds into a menu, and Tell the dev then stamped the note “Phone”. It now says “Desk” with the screen’s width.',
    'On such a screen the cursor now lands in the note’s box when Tell the dev opens, so you can type at once.',
    'On a phone nothing changes.',
  ],
}

export default note
