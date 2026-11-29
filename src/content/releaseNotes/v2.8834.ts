import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8834',
  date: '2026-11-28',
  title: 'The Contract library’s four tabs fit a phone',
  kind: 'fix',
  highlights: [
    'On a phone the Contract library’s fourth tab, Forms, ran off the right edge of the window. All four now read whole on one line, and the window no longer slides sideways.',
    'The hint in the Find an agreement box is shorter on a phone, so it is no longer cut mid word.',
    'In a signed paper’s window, Close and Open the PDF are tall enough for a thumb on a phone.',
    'Nothing changes at a desk.',
  ],
}

export default note
