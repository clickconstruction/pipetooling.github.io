import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9221',
  date: '2026-12-02',
  title: 'Signed record: Add to a list is a full press on a phone',
  kind: 'fix',
  highlights: [
    'On a phone, Add to a list in a signed paper\'s record was 18 px tall and hard to hit. It now stands a fingertip tall.',
    'A signed form\'s presses on that record stand a fingertip tall on a phone too: its PDF, its paper scan and the office section.',
    'Nothing changes at a desk. Each press there is the size it was.',
  ],
}

export default note
