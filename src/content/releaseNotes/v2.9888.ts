import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9888',
  date: '2026-12-24',
  title: 'People, Users on a phone has the Account and Sites lenses, and filter chips on Pay',
  kind: 'feature',
  highlights: [
    'On a phone, People, Users now has the Account lens. Each person is a row with their role and last sign-in. A tap opens their account.',
    'In that sheet you change Training mode and Supervision where they stand, with Keep and Cancel. The same people who may change them on a computer may change them here.',
    'The Pay lens on a phone has its filter chips back. A chip belongs to the lens you picked it in, so a chip from Contact never hides a person on Pay.',
    'A dev has the Sites lens on a phone too, with CountTooling and TakeoffTooling listed under each name.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
