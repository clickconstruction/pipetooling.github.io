import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9290',
  date: '2026-12-03',
  title: 'Schedule: an office day spent on bids reads as its bids',
  kind: 'feature',
  highlights: [
    'On the Schedule\'s People view and on Dispatch Mode\'s Schedule tab, an Office block reads Bids · 3 on a day the person kept a list of bids at clock out. Hold the pointer on it to see the office job.',
    'Press the block to see the bids: each one\'s number, its name and what was done. No time is shown. Open the office job is one press further.',
    'A day with no kept list reads as the Office block, as before.',
  ],
}

export default note
