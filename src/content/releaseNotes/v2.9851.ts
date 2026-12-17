import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9851',
  date: '2026-12-17',
  title: 'AI mode on Bids keeps your place',
  kind: 'feature',
  highlights: [
    'The app remembers Human or AI mode on each device. The first visit still opens in Human.',
    'Closing a bid brings you back to the same row. Back to board, Escape and the browser’s Back all do the same.',
    'A reload keeps the bid you had open. The search and the estimator stay when you switch to Human and back.',
    'A link to a bid now picks it in AI mode. A bid the AI board does not list opens in Human.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
