import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9007',
  date: '2026-11-29',
  title: 'A new version downloads only the files that changed',
  kind: 'fix',
  highlights: [
    'After an update, a device downloads only the files that changed. Before, it downloaded almost every file again.',
    'A usual update is now 3 to 7 files. It was about 740.',
    'This first update still downloads everything once. The updates after it are small.',
    'A browser too old to run the app now says so in words. On an iPhone that means older than iOS 16.4.',
  ],
}

export default note
