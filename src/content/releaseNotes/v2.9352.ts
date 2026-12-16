import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9352',
  date: '2026-12-04',
  title: 'Bids: a bundle price of a thousand or more reads with its comma',
  kind: 'fix',
  highlights: [
    'Edit Assembly and Save as Assembly now draw a bundle price as $1,750.00, never $1750.00.',
    'The price’s change press and the saved toast read the same way.',
    'The Assembly Book’s price list reads the same way too.',
  ],
}

export default note
