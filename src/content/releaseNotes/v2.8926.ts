import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8926',
  date: '2026-11-29',
  title: 'What we buy: a part priced by the hundred reads its real price',
  kind: 'fix',
  highlights: [
    'Price over time now reads the right price for a part whose supply house number was filed by the hundred or by the thousand. It would have read a hundredth of the price.',
    'No number on file was priced that way yet, so no chart you have seen was wrong.',
    'A part sold by the stick and priced by the foot reads as before.',
  ],
}

export default note
