import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9668',
  date: '2026-12-10',
  title: 'Where everyone is: a pin counts only the people whose clock in was there',
  kind: 'feature',
  highlights: [
    'For the people who approve hours, a job’s pin on the Currently In map leaves out anyone who clocked in away from the job (punch list #504).',
    'Tap a pin: each person reads on the lot in green, or has the amber line with the distance, what they said and Call.',
    'In the list beside the map a person who is away reads in amber, like 4 mi away. You never see a line about yourself.',
    'Under the map, for everyone: A place is kept when a person presses. Nobody is followed between presses.',
  ],
}

export default note
