import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9311',
  date: '2026-12-04',
  title: 'Overhead: office hours split onto bids count as bid labor',
  kind: 'feature',
  highlights: [
    'On People → Overhead, a day on the Office job that kept bids now shows its split hours as bid labor, under the bid.',
    'The week table, the pool chart, the Man hours card and Who makes up overhead all show it. Open a bid labor cell to see each bid and its hours.',
    'No total changes. Office labor goes down by what bid labor goes up, so no overhead rate moves.',
  ],
}

export default note
