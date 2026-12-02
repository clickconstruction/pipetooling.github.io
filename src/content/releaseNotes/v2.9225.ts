import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9225',
  date: '2026-12-02',
  title: 'Dev seat: each verb says whether it reads, plans or writes',
  kind: 'feature',
  highlights: [
    'An agent reads the app through the dev seat. The seat\'s list of verbs now marks each one as a read, a plan or a write.',
    'A tool that uses the seat no longer has to guess from a verb\'s name. Three verbs that change something have names that do not say so.',
    'Nothing a key can read or write changes, and no reply changes.',
  ],
}

export default note
