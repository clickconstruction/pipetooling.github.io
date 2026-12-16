import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9518',
  date: '2026-12-07',
  title: 'Bid history: a day two people kept counts as one day',
  kind: 'fix',
  highlights: [
    'On a bid’s History, On the clock counted a line for each person and called it a day. Two people on one day read as 2 days kept by 2 people.',
    'The days are now counted by themselves. The same list reads 1 day kept by 2 people.',
  ],
}

export default note
