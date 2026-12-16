import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9590',
  date: '2026-12-09',
  title: 'Bid Board Health: a breakdown of one bid reads right',
  kind: 'fix',
  highlights: [
    'In a person’s Breakdown window, the rule beside Worth read “those 1 bid” when the pick held one bid.',
    'It now reads “The bid value of that 1 bid.”',
  ],
}

export default note
