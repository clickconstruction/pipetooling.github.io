import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9667',
  date: '2026-12-10',
  title: 'People, Hours: where each clock in was pressed, against the job',
  kind: 'feature',
  highlights: [
    'In Clock sessions a row now reads on the lot in green when the clock in was within a quarter mile of the job (punch list #504).',
    'A clock in farther away gets an amber line with the distance, what the person said, what they pressed next, and Call.',
    'Nobody sees the line on their own row. A guessed place, a job with no point and an older clock in are not measured.',
    'A dev sets the quarter mile in Settings, Jobs, bills and liens, Clock in away from the job.',
  ],
}

export default note
