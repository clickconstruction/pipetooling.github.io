import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9719',
  date: '2026-12-11',
  title: 'Job window: a helper’s Last note names who wrote the note',
  kind: 'fix',
  highlights: [
    'On a helper’s phone, the job window’s Last note now names the writer, as in “Rosa Office, today at 2:10 PM”. Before, a note from the office read “Someone, today at 2:10 PM” (finding 1105, punch list #498).',
    'The notes under Notes and reports name the same writer.',
    'A helper is shown the name alone. Nothing else about the writer is read.',
  ],
}

export default note
