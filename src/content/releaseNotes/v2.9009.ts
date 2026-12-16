import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9009',
  date: '2026-11-29',
  title: 'Bid Board: a list that could not be read says so, with its reason',
  kind: 'fix',
  highlights: [
    'When the bids could not be read, the Bid Board used to say “No bids yet. New Bid adds the first.” It now says the bids could not be read, and why.',
    'When the read never went out, or the signal was lost, the board offers Retry and reads again by itself once the signal is back.',
    'Bids already on the screen stay there if a later read fails.',
  ],
}

export default note
