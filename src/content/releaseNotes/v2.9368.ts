import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9368',
  date: '2026-12-05',
  title: 'Scan a label: a letter O typed for a zero opens the box',
  kind: 'fix',
  highlights: [
    'A label’s code uses the numbers 0 to 9 and the letters A to F. A letter O typed for a zero, or an I or an L for a one, is now read as the number.',
    'Eight characters with a letter no code uses get their own line. The page used to say Type all eight characters to a person who had typed all eight.',
    'An address typed by hand that is not a code says That is not a box code. It used to offer Try again, which could never work.',
  ],
}

export default note
