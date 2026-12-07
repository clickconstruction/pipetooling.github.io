import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9454',
  date: '2026-12-07',
  title: 'Hire form on a phone: the boxes fit, and the reason has its own line',
  kind: 'fix',
  highlights: [
    'On a phone, the Name box ran under the Kind box, and Email under Starts. The end of a typed name was hidden.',
    'Now each of those boxes takes a row of its own on a phone, and no box runs under another.',
    'The reason a grey Hire press gives was squeezed to one word a line beside a long name. It now has a line of its own above the presses.',
  ],
}

export default note
