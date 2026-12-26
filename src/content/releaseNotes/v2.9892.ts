import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9892',
  date: '2026-12-24',
  title: 'Who’s where, Utilization and Person on a phone',
  kind: 'fix',
  highlights: [
    'On a phone, tap a head or a bar under People → Who’s where to read who, when and the note. A desk still reads them from a hover.',
    'A person’s Utilization card on a phone now shows their average, long days and hours outside the drawn week, and Weeks reads as rows.',
    'People → Person no longer cuts off its right edge on a narrow phone.',
    'The Assign packets and document windows under Contracts fit a narrow phone.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
