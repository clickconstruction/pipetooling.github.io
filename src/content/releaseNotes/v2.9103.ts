import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9103',
  date: '2026-11-30',
  title: 'Contract library: Escape on the Add a blank list shuts the list alone',
  kind: 'fix',
  highlights: [
    'With the Add a blank list open, pressing Escape closed the whole Contract library. Words typed and not yet saved were lost.',
    'Escape now shuts the list alone. The form and its words stay, and the cursor goes back to Add a blank.',
    'A second Escape closes the window, as before.',
  ],
}

export default note
