import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9044',
  date: '2026-11-30',
  title: 'People → Contracts: each Send to… says which paper it sends',
  kind: 'fix',
  highlights: [
    'In the Agreements panel, a screen reader now reads each Send to… button with its paper, such as Send to… Handbook.',
    'Before, every button in the list read the same two words.',
    'Nothing changes on screen.',
  ],
}

export default note
