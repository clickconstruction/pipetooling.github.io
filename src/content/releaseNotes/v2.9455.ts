import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9455',
  date: '2026-12-07',
  title: 'Form Studio: Republish keeps the paper’s audience and version date',
  kind: 'fix',
  highlights: [
    'Republish opened on the audience sub for every form, and with no version date. One press could turn a staff paper into a sub’s.',
    'Now the window opens on the paper’s own audience and version date, as it already did for the packet and the name.',
    'A paper for an audience the Studio does not publish itself keeps that audience unless you change it.',
  ],
}

export default note
