import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9601',
  date: '2026-12-09',
  title: 'Search: a hidden ZZ test change order is counted',
  kind: 'fix',
  roles: ['dev'],
  highlights: [
    'On a device that hides ZZ test jobs, a search for "CO" and a number drew no change order row for a ZZ Test customer. No line said a row was left out.',
    'The line that counts hidden ZZ test rows now counts change orders too. Its press, Show ZZ test jobs, shows them.',
  ],
}

export default note
