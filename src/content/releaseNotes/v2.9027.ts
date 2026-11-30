import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9027',
  date: '2026-11-29',
  title: 'A new version is a much smaller download',
  kind: 'fix',
  highlights: [
    'A usual update is now about a third of a megabyte to download. It was about 4 MB.',
    'A new release note or a changed guide no longer downloads every note and every guide again.',
    'This update itself downloads about a quarter of the app once. The updates after it are small.',
  ],
}

export default note
