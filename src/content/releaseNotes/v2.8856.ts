import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8856',
  date: '2026-11-29',
  title: 'The sign-in link for the browser pane works on a computer that keeps its settings in two files',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'A developer’s tool makes a one-time sign-in link for the test browser. It stopped on a computer that keeps the project’s address in one settings file and the secret in another.',
    'The tool now reads both files, the way the app itself does.',
  ],
}

export default note
