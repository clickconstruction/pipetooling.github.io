import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9567',
  date: '2026-12-08',
  title: 'Estimates: the list and every estimate open again',
  kind: 'fix',
  highlights: [
    'The Estimates page showed no rows, with the words *Couldn’t load estimates*, and an estimate or a change order would not open. Both load again.',
    'The same mend covers the estimates on the Map and the estimates listed on Documents.',
    'It began when change orders learned to name their job (v2.9554). No estimate or change order was lost or changed.',
  ],
}

export default note
