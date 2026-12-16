import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9598',
  date: '2026-12-09',
  title: 'Bid Board Health: By GC says what a dash means, and stars the company\'s rate too',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'In a person\'s breakdown, the note under By GC now says a dash means none is marked yet. Before, only a screen reader was told.',
    'The company\'s rate with a GC carries the star when the company has under 5 marked bids with that GC, as the person\'s rate does.',
  ],
}

export default note
