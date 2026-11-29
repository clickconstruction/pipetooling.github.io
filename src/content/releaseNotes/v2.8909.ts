import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8909',
  date: '2026-11-29',
  title: 'Bid Board: the page no longer slides sideways on the narrowest phones',
  kind: 'fix',
  highlights: [
    'On a 320 px wide phone the Bid Board slid sideways, since each card’s row of link icons grew to seven.',
    'The row now narrows with the card, and every icon keeps its place.',
    'On every wider phone, and at a desk, the row is exactly as it was.',
  ],
}

export default note
