import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9194',
  date: '2026-12-02',
  title: 'My Time: a day you open shows the bids it kept',
  kind: 'feature',
  highlights: [
    'Open a day from My Time, and a day that kept a list of bids now shows them above its hours.',
    'Each bid is a label that says what was done on it, such as priced or counted. Press a label to read more.',
    'The office sees the same labels when it opens a person’s day from People → Hours. A crew lead does not.',
    'A day with no kept list looks as it did, and nothing about the hours or pay changes.',
  ],
}

export default note
