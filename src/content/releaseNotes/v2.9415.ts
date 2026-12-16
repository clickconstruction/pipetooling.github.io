import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9415',
  date: '2026-12-06',
  title: 'Supply bills: Open the bill opens the bill',
  kind: 'fix',
  highlights: [
    'On a bill\'s own page, Open the bill landed on Supply houses and opened nothing.',
    'It now opens the bill\'s house and the bill\'s Edit window.',
    'A bill that is no longer on file says so.',
  ],
}

export default note
