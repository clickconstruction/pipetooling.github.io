import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9500',
  date: '2026-12-07',
  title: 'Bids: a robot’s fixtures stay closed until its seal or your check',
  kind: 'infra',
  highlights: [
    'The fixtures a robot finds on your bid, with its prices, can no longer be read before the robot seals its number.',
    'They open as they always did on the Counts tab: at the seal, or when you check them on a bid set Beside me.',
    'A fixture already in your count, and a bid already sent, read as before.',
    'Nothing changes on a screen.',
  ],
}

export default note
