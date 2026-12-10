import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9648',
  date: '2026-12-09',
  title: 'Projects: a refused Add or Remove superintendent keeps the list on the page',
  kind: 'fix',
  highlights: [
    'When the app refuses Add or Remove on a project’s superintendent, the Projects list stays on the page. Before, the whole list was replaced by the refusal.',
    'The reason shows in red over the list, and it clears on the next Add or Remove.',
  ],
}

export default note
