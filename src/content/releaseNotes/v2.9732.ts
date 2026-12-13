import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9732',
  date: '2026-12-13',
  title: 'Estimates: a change order that nets below $0 says why it is not saved',
  kind: 'fix',
  highlights: [
    'A change order whose lines net below $0 cannot be saved yet. Save draft now says so once, in plain words, and names the next press. Before, three red messages showed the database’s own words (finding 1109, punch list #507).',
    'Nothing else changes: a credit that added work covers is saved as before.',
  ],
}

export default note
