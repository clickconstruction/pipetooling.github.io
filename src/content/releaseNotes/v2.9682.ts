import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9682',
  date: '2026-12-10',
  title: 'The Currently In bar stays when My Team has nobody in',
  kind: 'fix',
  highlights: [
    'On the Dashboard, pressing My Team with nobody on your team clocked in no longer takes the whole bar away. Before, the switch went with it and only People, Hours could bring it back (finding 1092).',
    'The bar keeps its head and its My Team and Company switch, and says nobody on your team is clocked in.',
    'Company is one press away, on the switch or in that sentence.',
  ],
}

export default note
