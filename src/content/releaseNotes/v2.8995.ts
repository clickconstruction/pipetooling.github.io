import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8995',
  date: '2026-11-29',
  title: 'The app saves itself to a device several times faster',
  kind: 'fix',
  highlights: [
    'A new device, or a new version, saves the app’s files six at a time. Before, it was one at a time.',
    'One file that fails on a weak signal is asked for again. Before, it stopped the whole save.',
    'A new version still takes over only when all of it is on the device.',
  ],
}

export default note
