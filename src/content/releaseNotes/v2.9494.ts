import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9494',
  date: '2026-12-07',
  title: 'Needs you: swipe the card to look at the others',
  kind: 'feature',
  highlights: [
    'In Walk the list, swipe the card left for the next card and right for the one before. The card follows your finger and settles on the card you stopped at.',
    'A swipe only looks. It marks nothing handled and takes nothing off the list, so a card you cannot take care of right away stays where it is.',
    'The dashes and the count follow the card you see, and a press on a dash jumps to its card.',
    'At a desk, the two arrows beside the count and the left and right arrow keys make the same move.',
  ],
}

export default note
