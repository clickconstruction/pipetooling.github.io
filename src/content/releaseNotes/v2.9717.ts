import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9717',
  date: '2026-12-11',
  title: 'Projects: a refused Add superintendent says why on the project’s own row',
  kind: 'fix',
  highlights: [
    'When the app refuses Add or Remove on a project’s superintendents, the red line with the reason is now drawn on that project’s row. Before, it stood over the top of the list, out of sight from a project further down (finding 1087, punch list #494).',
    'The next Add or Remove clears it, as before.',
  ],
}

export default note
