import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8950',
  date: '2026-11-29',
  title: 'People, HR: a quick press on a name is never taken for a link',
  kind: 'fix',
  highlights: [
    'A press on a name made the moment the list appears no longer scrolls the page to the file or moves the focus off the press.',
    'A link to a person’s file still brings the file into view once, as before.',
  ],
}

export default note
