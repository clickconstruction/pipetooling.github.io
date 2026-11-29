import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8915',
  date: '2026-11-29',
  title: 'People, Hours: each session’s presses say whose session they act on',
  kind: 'fix',
  highlights: [
    'For a screen reader, each press on a clock session’s row now says whose session it is, its day and its hours. Before, six rows read Reject six times.',
    'This covers Approve, Reject, Edit, Force clock out, Revoke, Return to pending and Delete on the Hours lists.',
    'The words on each press are the same as before.',
  ],
}

export default note
