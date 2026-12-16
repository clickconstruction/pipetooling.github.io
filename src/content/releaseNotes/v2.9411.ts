import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9411',
  date: '2026-12-06',
  title: 'Lien window: it comes back after a quick close of Edit Job',
  kind: 'fix',
  highlights: [
    'A door on the Retainage tab opens Edit Job, and the Lien window comes back once you save and close.',
    'Typing a figure and pressing Close at once saved the figure, but the Lien window did not come back.',
    'It now comes back when that save lands, a moment after the close.',
  ],
}

export default note
