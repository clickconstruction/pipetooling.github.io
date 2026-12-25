import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9894',
  date: '2026-12-25',
  title: 'Clock sessions, Due by Team and Teams from a phone',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'On a phone, a team’s cost table reads as one row for each person, with the total at the end and only the days that cost something. It used to run off the side of the screen.',
    'Under Due by Team, a team’s line says it opens a ledger and is tall enough to tap.',
    'In Clock sessions, a day spent on bids shows the job behind it, which was on a hover a phone does not have.',
    'Every button in the three lists is a thumb’s size on a phone. A desk draws them as it did.',
  ],
}

export default note
