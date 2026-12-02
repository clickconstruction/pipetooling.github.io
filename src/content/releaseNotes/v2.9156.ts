import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9156',
  date: '2026-12-02',
  title: 'Lien desk Board: a paid lien counts the ten days to its release',
  kind: 'feature',
  highlights: [
    'When a payer has asked for a release in writing, the lien’s chip in Paid awaiting release counts the ten days, like release due in 4 days.',
    'The chip is amber while the days run and red once the day has passed, like release 2 days late. Those chips come first in the bin.',
    'The line under Lien in place now always says how many liens counsel is due on, and says none when that is the count.',
  ],
}

export default note
