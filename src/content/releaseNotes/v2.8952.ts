import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8952',
  date: '2026-11-29',
  title: 'State roll: a place for what a search finds about a licensed plumber',
  kind: 'infra',
  highlights: [
    'The database can now keep a find about a person on the state’s roll: an employer, or a company’s phone or email, with the page it was read on.',
    'A find is not a fact until someone here checks it. A match by name alone and a person’s own cell cannot be kept at all.',
    'A person can be marked do not contact and still stay on the roll.',
    'Nothing on screen changes yet, and no find is loaded. The person’s sheet comes next.',
  ],
}

export default note
