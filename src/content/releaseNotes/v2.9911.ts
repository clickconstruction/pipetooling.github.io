import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9911',
  date: '2026-12-26',
  title: 'The code check runs on a faster compiler',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code check took about five minutes from nothing on a developer’s Mac. It now takes about 17 seconds.',
    'After a change to a file most of the app reads, it took about three and a half minutes. It now takes about 13 seconds.',
    'The check found 19 places where the older compiler let a loose type pass. Each one is mended.',
  ],
}

export default note
