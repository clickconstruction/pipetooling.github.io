import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9338',
  date: '2026-12-05',
  title: "Bids: a robot's copy of a bid stays closed until our number is on record",
  kind: 'fix',
  highlights: [
    "A robot's copy of one of our bids keeps its counts, prices and notes closed until our own bid is sent.",
    "Recording your best effort opens the copy too, so the robot's envelope still shows its line by line comparison.",
    'Before, only the screens kept a copy out of sight, and one press on the robot sheet did not.',
  ],
}

export default note
