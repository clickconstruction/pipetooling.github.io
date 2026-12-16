import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9378',
  date: '2026-12-05',
  title: 'Accounts Receivable on a phone: the window keeps to its own width',
  kind: 'fix',
  highlights: [
    'On a phone the top of the Accounts Receivable window ran past its edge. Bank transfer details was cut, and the more menu and Close were out of sight.',
    'The top now wraps. The title and Close share the first line, the presses sit under them, and the count to match has a line of its own.',
    'Each Retainage held card now keeps inside the window. The amount reads whole, and Draft the release bill and Open the job sit under the age line.',
  ],
}

export default note
