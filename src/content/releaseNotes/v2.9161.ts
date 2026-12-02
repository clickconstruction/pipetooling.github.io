import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9161',
  date: '2026-12-02',
  title: 'Takeoffs: a lone bundle price starts as Use for takeoff',
  kind: 'feature',
  highlights: [
    'Save as Assembly on a fixture: when the assembly has one bundle price, Use for takeoff starts picked. Saving puts one bundle line at that price on the fixture, with no extra press.',
    'With two or more bundle prices none is picked. You pick the one the fixture should use, as before.',
    'A new last choice, Keep the part lines, saves the assembly and its prices and leaves the fixture as it is.',
    'The save button says what it will do: Save and use $2,544.60 when a price is picked, Save assembly when the part lines stay.',
  ],
}

export default note
