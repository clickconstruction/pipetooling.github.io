import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9785',
  date: '2026-12-15',
  title: 'Retry the Subs Ledger in People and Jobs',
  kind: 'fix',
  highlights: [
    'When payments fail to load, the Ledger hides unverified totals and explains the problem.',
    'Press Retry ledger to read the sheets and payments again without leaving the page.',
  ],
}

export default note
