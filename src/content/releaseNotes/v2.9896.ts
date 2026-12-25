import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9896',
  date: '2026-12-25',
  title: 'Picking a person on a phone under Person and HR',
  kind: 'fix',
  highlights: [
    'On a phone each name under People → Person is a line tall enough to tap. A name that needs you says why under it, since a phone has no hover.',
    'The hint over the list now says where the list is. A phone reads Pick a person below, and a desk still reads on the left.',
    'People → HR draws its list the same way on a phone, with each file’s count of entries in words.',
    'The search box and the way back to All people stand a fingertip tall on a phone on both tabs.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
