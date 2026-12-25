import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9899',
  date: '2026-12-25',
  title: 'People on a phone: a search box no longer zooms the page',
  kind: 'fix',
  highlights: [
    'On an iPhone, tapping a small search box zoomed the whole page in and left it zoomed. Every box you type in or pick from under People is now large enough that it does not.',
    'That covers the search on Users, Person, Contracts, HR, Vehicles and Feedback, the person on Day book and the range on Review. The pay tabs already had it.',
    'A desk draws every box as it did.',
  ],
}

export default note
