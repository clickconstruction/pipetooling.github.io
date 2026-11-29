import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8905',
  date: '2026-11-29',
  title: 'Contract library: a kept paper says where its words came from',
  kind: 'fix',
  highlights: [
    'A paper kept from a built paper showed three raw tags on its row, one of them a long id.',
    'Its row now says it in words: Made from the built paper, its revision and its level.',
    'Those facts are no longer in the Tags box, so an edit cannot take them off by mistake.',
  ],
}

export default note
