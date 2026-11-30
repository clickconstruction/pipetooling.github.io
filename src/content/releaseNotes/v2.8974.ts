import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8974',
  date: '2026-11-29',
  title: 'A shared guide link: the sign-in page says a guide is waiting',
  kind: 'fix',
  highlights: [
    'Open a shared guide link while signed out, and the sign-in page now says “A guide is waiting for you. Sign in and it opens.”',
    'It said nothing before, so the page looked like any sign-in.',
  ],
}

export default note
