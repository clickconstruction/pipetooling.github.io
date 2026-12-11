import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9716',
  date: '2026-12-11',
  title: 'My jobs: a helper’s note line names who wrote the note',
  kind: 'fix',
  highlights: [
    'On a helper’s Inbox, a job’s line under My jobs now opens with the writer’s name, as in “Rosa, today: The riser is in.” Before, a note from the office read “today: The riser is in.” with no name (finding 1103, punch list #498).',
    'A helper is shown the name alone. Nothing else about the writer is read.',
  ],
}

export default note
