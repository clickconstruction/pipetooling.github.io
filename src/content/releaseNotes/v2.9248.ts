import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9248',
  date: '2026-12-02',
  title: 'Contracts: one line says why the filter presses are dead while you search',
  kind: 'fix',
  highlights: [
    'On People, Contracts the four filter presses go dead while a search is typed. The reason showed only when a mouse rested on a press, so a phone showed none.',
    'One line now reads under the four presses while a search is typed: Search looks across everyone. Clear the search to filter.',
    'The line goes when the search is cleared. A screen reader hears the reason once for the group.',
  ],
}

export default note
