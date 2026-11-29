import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8849',
  date: '2026-11-29',
  title: 'The code check reads the lowest layer once, and holds less memory',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code check ran as three programs, and each one read the lowest layer of the code in full.',
    'That layer is now checked once, first, and the three read its summary. The largest program holds about a fifth less memory, so the check has room for months of growth.',
    'The check that runs before each release of the app works the same way.',
  ],
}

export default note
