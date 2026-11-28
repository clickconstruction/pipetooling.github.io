import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8787',
  date: '2026-11-28',
  title: 'Bids: the development filter is a grey house, and a pick shows on it',
  kind: 'feature',
  highlights: [
    'On the Bid Board, the development filter beside the search is now a grey house. It takes 36 px where the old box took 178, and the search box has the rest.',
    'Press it for a menu drawn by the app. Every row shows how many bids it holds, and No development set has its own line.',
    'Pick a development and the house turns into a blue chip with its name. The × on the chip shows every bid again.',
    'The address keeps the pick, so a link to one development’s bids can be sent. The foot of the menu opens the picked development in a window.',
  ],
}

export default note
