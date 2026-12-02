import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9139',
  date: '2026-12-01',
  title: 'Contract library: closing asks first when a form holds words you did not save',
  kind: 'fix',
  highlights: [
    'Escape or Close used to shut the Contract library at once. Words typed into a paper and not yet saved were lost.',
    'The library now asks first. Keep editing goes back to the form with your words. Close without saving closes it.',
    'A form you did not change still closes in one press.',
    'The Contract Book opened from People, Contracts asks the same way.',
  ],
}

export default note
