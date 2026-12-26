import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9875',
  date: '2026-12-24',
  title: 'Writeups on a phone',
  kind: 'feature',
  highlights: [
    'On a phone, People → Writeups now reads as rows, with no sideways scroll.',
    'Each record leads with the person and its status, and View, Edit and Delete sit under it in reach of a thumb.',
    'New writeup and Manage templates open windows that fit the phone. They stood wider than the screen.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
