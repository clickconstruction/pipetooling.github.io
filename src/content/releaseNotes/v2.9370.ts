import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9370',
  date: '2026-12-05',
  title: 'The Punch list: a card’s own address lands on the card',
  kind: 'fix',
  highlights: [
    'An address that names a card, like the one the search at the top opens, now goes to that card. The page used to open at its top and leave you to find the card.',
    'It works in By group and in By number, on a first open and on a move inside the app.',
    'A reader who lands on Waiting on a person by default gets the groups for a card’s own address, since every open card is a row there.',
  ],
}

export default note
