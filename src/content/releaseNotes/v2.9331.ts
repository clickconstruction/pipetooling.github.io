import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9331',
  date: '2026-12-04',
  title: "Bids: a robot's copy of a bid stays closed until our own bid is sent",
  kind: 'fix',
  highlights: [
    "A robot's copy of one of our bids now keeps its counts, prices and notes closed until our own bid has gone out.",
    'Before, only the screens kept them out of sight. Now the records themselves do, so a number seen early cannot sway ours.',
    "Nothing changes once the bid is sent. The audit of a robot's bid and the Robot Board read as they did.",
  ],
}

export default note
