import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9739',
  date: '2026-12-13',
  title: 'Scan a machine label to open its check',
  kind: 'fix',
  highlights: [
    'Everyone signed in can scan a label to check a machine they already have access to.',
    'If the label cannot open a machine for you, ask Dispatch to check the label and your access.',
    'Scanning another label clears the last check while the next machine loads.',
  ],
}

export default note
