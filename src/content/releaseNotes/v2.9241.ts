import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9241',
  date: '2026-12-02',
  title: 'Pay: a payment\'s Delete and the offset entries\' presses are full presses on a phone',
  kind: 'fix',
  highlights: [
    'On a phone, Delete beside a payment in Payment details was 19 px tall. It now stands a fingertip tall.',
    'On a phone, the small icon presses on a row of All offset entries stand a fingertip square: apply, edit and delete.',
    'Nothing changes at a desk. Each press there is the size it was.',
  ],
}

export default note
