import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9847',
  date: '2026-12-17',
  title: 'AI mode on Bids points at the bids that need you',
  kind: 'fix',
  highlights: [
    'Needs your attention now includes each bid the robot cannot start, and a line under the name says why. A sealed robot price no longer counts, because nobody can act on it until the bid goes out.',
    'The Next step button says what to do and opens it. Add plans opens the bid on the plans field, Answer 2 questions opens the questions and Open Counts opens Counts.',
    'A missing or past deadline no longer hides the real next step.',
    'A bid sent to one GC stays in AI mode until every other GC has its own letter.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
