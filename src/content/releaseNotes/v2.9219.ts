import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9219',
  date: '2026-12-02',
  title: 'Release of record: correct a saved release’s payment date',
  kind: 'fix',
  highlights: [
    'A saved release could not be corrected. A wrong payment date meant voiding the release and making it again.',
    'The date now stands under The paper on a saved release. Press it, set the right day and press Keep.',
    'Once the county’s recorded day is kept, the date is locked. The paper is the county’s record from then on.',
  ],
}

export default note
