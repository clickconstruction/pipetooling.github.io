import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9780',
  date: '2026-12-15',
  title: 'Retry missing payment details on People → Subs',
  kind: 'fix',
  highlights: [
    'If payments fail to load, the roster shows Balances unavailable and hides amounts and settlement labels.',
    'Press Retry balances to refresh totals, rows and the selected sub’s sheets together.',
  ],
}

export default note
