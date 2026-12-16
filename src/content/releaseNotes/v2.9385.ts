import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9385',
  date: '2026-12-05',
  title: 'Banking: Approve all turns grey when it cannot be pressed',
  kind: 'fix',
  highlights: [
    'On Banking, under Accounting, Approve all stayed bright green while the list was loading and while nothing shown could be approved. It looked ready and did nothing.',
    'It is now grey whenever it cannot be pressed, in light and in dark.',
    'When there is something to approve it is green again and carries its count, as before.',
  ],
}

export default note
