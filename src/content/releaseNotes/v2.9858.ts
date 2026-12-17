import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9858',
  date: '2026-12-17',
  title: 'AI mode on Bids starts an estimator on their own bids',
  kind: 'feature',
  highlights: [
    'An estimator who opens AI mode sees My bids first. Press All to see every open bid. Everyone else still starts on All.',
    'When a search finds only bids that are not yours, one press shows them and keeps the words you typed.',
  ],
  roles: ['estimator', 'dev', 'master_technician', 'assistant', 'controller'],
}

export default note
