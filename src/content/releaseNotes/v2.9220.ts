import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9220',
  date: '2026-12-02',
  title: 'Dev seat: whoami answers short',
  kind: 'feature',
  highlights: [
    'An agent that reads the app through the dev seat calls whoami first. Its reply named every write verb each time, about 1,300 tokens a call.',
    'The reply now counts them and fits in a few lines. Asking with detail brings the whole reply back, as it was.',
    'Nothing a key can read or write changes.',
  ],
}

export default note
