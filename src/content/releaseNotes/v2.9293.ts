import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9293',
  date: '2026-12-03',
  title: 'People: no invite for a person whose account is archived',
  kind: 'fix',
  highlights: [
    'A person whose account was archived could still show a row on People → Users with Invite as user. That invite would have made them a second person, so the row no longer offers it.',
    'Their login is made on their own desk: Restore, then Attach a login. Their hours and pay stay on the one person.',
    'The invite window sends nothing for a person who already has a place here, and says where their login is made.',
  ],
}

export default note
