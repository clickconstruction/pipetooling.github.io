import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9722',
  date: '2026-12-13',
  title: 'Projects: a refused Add superintendent stays in view after its window closes',
  kind: 'fix',
  highlights: [
    'When the app refuses Add or Remove on a project at the foot of the screen, the page now moves to the red line once the window has closed. Before, the closing window put the page back and the line stayed under the screen’s edge (finding 1107, punch list #494).',
    'When the line already shows, the page does not move.',
  ],
}

export default note
