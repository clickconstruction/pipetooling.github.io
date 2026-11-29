import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8919',
  date: '2026-11-29',
  title: 'The code check reads the screens’ building blocks once',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code check ran as four programs, and three of them each read every building block of the screens in full.',
    'Those building blocks are now checked once, as a program of their own, and the others read its summary.',
    'The check of the tests is several times faster, and each program has room to grow with the app.',
  ],
}

export default note
