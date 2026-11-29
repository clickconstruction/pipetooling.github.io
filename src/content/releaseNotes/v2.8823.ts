import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8823',
  date: '2026-11-28',
  title: 'My finish date: a typed reason ends its line with a full stop',
  kind: 'fix',
  highlights: [
    'A reason typed with no full stop now ends as a sentence, on the pace card’s You said row and on the Projects board.',
    'A reason that already ends in a full stop, a question mark or an exclamation mark reads as typed.',
  ],
}

export default note
