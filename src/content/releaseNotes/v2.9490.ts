import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9490',
  date: '2026-12-07',
  title: 'Bids of the day: a bid open on the Bid Board or Followup counts',
  kind: 'fix',
  highlights: [
    'A bid read in its window on the Bid Board or Followup was not seen, so Your bids today could say the app saw no bid.',
    'The time a bid’s window is open now counts toward that bid, as time on Counts or Pricing does.',
    'The same rules hold: a glance under five seconds counts for nothing, and the count stops five minutes after your last press.',
  ],
}

export default note
