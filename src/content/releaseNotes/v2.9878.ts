import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9878',
  date: '2026-12-24',
  title: 'The superintendents’ scoreboard on a phone',
  kind: 'feature',
  highlights: [
    'On a phone, People → Review → Scoreboard now reads as rows, with no sideways scroll.',
    'Each superintendent’s first line ends on the bonus, which was the last column and off the screen.',
    'Jobs signed off, hours, days and labor kept follow with their names.',
  ],
  roles: ['dev', 'master_technician', 'controller'],
}

export default note
