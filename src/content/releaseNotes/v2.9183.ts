import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9183',
  date: '2026-12-02',
  title: 'Takeoffs: Edit Assembly says which bundle price the line uses',
  kind: 'feature',
  highlights: [
    'Edit Assembly, opened from a bundle line, has a Use for takeoff radio on each bundle price. The marked one is the price the fixture’s line is at now.',
    'Pick another radio to put that price on the line. A line of words under the prices says whose line it is and what it is at.',
    'When you add the only bundle price there, it goes on the line by itself and the window says that it did. A second price moves nothing until you pick it.',
  ],
}

export default note
