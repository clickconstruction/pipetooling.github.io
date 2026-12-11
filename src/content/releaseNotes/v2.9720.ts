import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9720',
  date: '2026-12-11',
  title: 'Projects: a refused Add superintendent is brought into view',
  kind: 'fix',
  highlights: [
    'When the app refuses Add or Remove on a project’s superintendents, the page now moves just enough to show the red line with the reason. Before, on a project at the foot of the screen the line drew under the screen’s edge (finding 1106, punch list #494).',
    'When the line already shows, the page does not move.',
  ],
}

export default note
