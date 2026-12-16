import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9827',
  date: '2026-12-16',
  title: 'Follow the steps people take on a bid',
  kind: 'feature',
  highlights: [
    'Bids records which buttons people press and in what order. It leaves out typed text, prices and customer names.',
    'Developers can open Button history on the Bid Board and choose a bid to see each visit alongside the recorded sent date.',
    'A press can help explain the path someone took. Check the saved bid to confirm what changed.',
  ],
}

export default note
