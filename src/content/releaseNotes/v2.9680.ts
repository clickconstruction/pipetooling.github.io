import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9680',
  date: '2026-12-10',
  title: 'A guide’s link to a heading of another guide goes to the heading',
  kind: 'fix',
  highlights: [
    'A link in one guide to a heading of another guide now opens that guide at the heading. Before, it opened the guide and left you wherever you had scrolled (finding 1091).',
    'The address keeps the heading, so a copied address opens at the same place.',
    'The same holds for a door in the app that opens a guide at a heading, and for an old guide address that names one.',
  ],
}

export default note
