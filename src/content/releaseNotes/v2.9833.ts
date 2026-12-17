import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9833',
  date: '2026-12-17',
  title: 'The Day book lives in one place, under People → Review',
  kind: 'feature',
  highlights: [
    'Find the Day book under People → Review, beside the Scoreboard and Scores.',
    'Bids no longer has its own Day book tab. Bids → Estimators has a link to it instead.',
    'Old links still work and open the same week and person.',
  ],
  roles: ['dev', 'controller'],
}

export default note
