import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9876',
  date: '2026-12-24',
  title: 'A person’s row on a phone opens what the desk’s row shows',
  kind: 'feature',
  highlights: [
    'On a phone, every row on People, Users now ends in ⋯. It opens a sheet for that person. Before, the row’s actions needed a left swipe that nothing on the screen showed.',
    'The sheet has Call and Email, what needs you with the press that clears each, the person’s active projects, and the row’s menu. A dev finds Imitate there too.',
    'The hours count on a row is now a press. It opens that person’s hours waiting for approval.',
    'A teammate who is away gets the same ⋯. The line about roster records with no login and + Add to roster are on a phone too.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
