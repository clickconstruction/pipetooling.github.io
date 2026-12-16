import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9410',
  date: '2026-12-06',
  title: 'Contracts library: saving over a deleted paper says so and offers a copy',
  kind: 'fix',
  highlights: [
    'A save to a paper that someone deleted meanwhile answered in a developer’s words and named no way on.',
    'The form now says the paper was deleted and that your words are still in it.',
    'Keep mine as a copy stands below, and saves your words as a new paper.',
  ],
}

export default note
