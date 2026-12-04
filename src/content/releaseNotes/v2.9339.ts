import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9339',
  date: '2026-12-04',
  title: "Bids: the lock on a robot's copy of a bid is taken back",
  kind: 'fix',
  highlights: [
    "Earlier today a robot's copy of a bid was closed until our own bid was sent. That is taken back.",
    "It would have emptied the robot's envelope for a bid whose best effort is recorded before the send.",
    "A robot's copy reads as it did yesterday. A corrected lock waits for a look before it ships.",
  ],
}

export default note
