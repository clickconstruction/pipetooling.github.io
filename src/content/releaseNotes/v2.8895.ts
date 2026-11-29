import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8895',
  date: '2026-11-29',
  title: 'A signed form says which answers the signer changed from what we sent',
  kind: 'feature',
  highlights: [
    'When we fill a form in ahead, the signed record now says beside each answer whether they left it as we sent it, changed it, or typed it themselves.',
    'A form sent with nothing filled in ahead, and a form signed before this, show their answers as before.',
  ],
}

export default note
