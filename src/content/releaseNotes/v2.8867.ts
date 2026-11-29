import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8867',
  date: '2026-11-29',
  title: 'The screens’ building blocks no longer read from the pages above them',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'Three building blocks read from a page or from the list of release notes. Each now gets what it needs handed down or from the shared layer below.',
    'A check now refuses a new reach of that kind. It clears the way for the next cut in the app’s code check, the one that makes it faster.',
  ],
}

export default note
