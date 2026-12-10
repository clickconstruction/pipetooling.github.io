import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9661',
  date: '2026-12-10',
  title: 'My numbers: Bids sent joins the list',
  kind: 'infra',
  highlights: [
    'Bids sent is the eighth number a person may keep on their Dashboard (punch list #506).',
    'It counts the bids sent in the last four weeks and opens the Bid Board, where the card Last 4 weeks shows the same count.',
    'An estimator starts on Bids sent, Answered within the hour and Milestones made.',
    'Nothing on a screen changes yet. The tile is drawn once its count is read, in a later update.',
  ],
}

export default note
