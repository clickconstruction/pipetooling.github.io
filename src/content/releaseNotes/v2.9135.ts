import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9135',
  date: '2026-12-01',
  title: 'Contract library: the Add a blank list comes into view when it opens',
  kind: 'fix',
  highlights: [
    'On a phone, Add a blank sits at the foot of the screen. Its list opened below the screen, so nothing seemed to happen, and a second press shut it.',
    'The screen now moves just enough to show the list when it opens.',
    'A list already in view moves nothing.',
  ],
}

export default note
