import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8790',
  date: '2026-11-28',
  title: 'Bids: what the price cards’ presses do has a piece of its own, with tests',
  kind: 'infra',
  roles: ['dev'],
  highlights: [
    'Behind the scenes, what a press on a price card does moved out of the big Pricing file into a small piece of its own: viewing a price, making it the base, offering it, adding another price or an alternate with its own takeoff, copying prices and renaming.',
    'Each press, what it writes and what it says were pinned by tests on the screen before the move.',
    'Nothing changes on screen.',
  ],
}

export default note
