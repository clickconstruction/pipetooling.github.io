import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8829',
  date: '2026-11-28',
  title: 'Bids with no signal says there is no signal',
  kind: 'fix',
  highlights: [
    'Opened with no signal, the Bids page said You do not have access to Bids. It now says there is no signal, and that Bids opens by itself when the signal is back.',
    'When the signal comes back, the page reads your role again and opens.',
    'A role that may not open Bids is told so, as before.',
  ],
}

export default note
