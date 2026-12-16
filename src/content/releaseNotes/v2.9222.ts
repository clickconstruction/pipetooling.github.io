import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9222',
  date: '2026-12-02',
  title: 'Release of record: a held release holds its print',
  kind: 'fix',
  highlights: [
    'A saved release whose job owed money again was held on Payoffs and on the day’s run. The Release of record tab still let it print.',
    'The tab now holds the same release. Its two print buttons wait, and the reason stands under them in red.',
    'A release whose check came back is held the same way. A release the county already recorded is not held.',
  ],
}

export default note
