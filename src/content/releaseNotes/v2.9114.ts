import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9114',
  date: '2026-12-01',
  title: 'Lien desk: the tab counts only the rows you can act on',
  kind: 'fix',
  highlights: [
    'The number on the Lien desk’s tab is now the rows that have a press for you.',
    'An affidavit on public property has no press for anyone. It sits under Waiting on someone else and is no longer counted.',
    'So the tab’s number and the rows above Waiting on someone else always agree, on a computer and on a phone.',
  ],
}

export default note
