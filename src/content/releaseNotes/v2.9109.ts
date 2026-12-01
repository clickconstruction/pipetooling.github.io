import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9109',
  date: '2026-11-30',
  title: 'Signing code: the page a scan opens tries once more by itself, and a fixed box loses its red mark',
  kind: 'fix',
  highlights: [
    'On a phone, Read the paper could answer "No connection" after the person had taken a few minutes to type. A second press then worked.',
    'The page now sends once more by itself before it says anything. Nobody gets a second paper: the same person is handed the paper they started.',
    'A box marked in red loses its mark as soon as you type in it. The email and the mobile lose it together, since one of the two is enough.',
  ],
}

export default note
