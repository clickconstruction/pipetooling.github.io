import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9487',
  date: '2026-12-07',
  title: 'Bids: a bid can keep how a robot bids on it',
  kind: 'infra',
  highlights: [
    'A bid now has a place to keep how a robot bids on it: beside the estimator, or blind to the end.',
    'Every bid reads blind, as it did. Nothing changes on a screen yet.',
    'The choice of three on the bid form and the robot sheet is the next change.',
  ],
}

export default note
