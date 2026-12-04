import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9338',
  date: '2026-12-04',
  title: "Bids: a robot's copy opens when you record your best effort",
  kind: 'fix',
  highlights: [
    "A robot's copy of a bid now opens when its run is scored, not only when our bid is sent.",
    "So recording your best effort still opens the robot's envelope with its line by line comparison.",
    "A copy stays closed while our bid is not sent and the robot's run is not scored.",
  ],
}

export default note
