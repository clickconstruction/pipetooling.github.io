import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9912',
  date: '2026-12-26',
  title: 'Jobs: the database checks who you are once per list, not once per job',
  kind: 'fix',
  highlights: [
    'Every list of jobs was slow to arrive. The database was checking who you are once for every job it read.',
    'It now checks once per list. On the live data a read of every job went from about 265 milliseconds to 3 for the office, and from 300 to 9 for a helper.',
    'A job’s bills, payments, fixtures, materials and team rows read the same way, in about 1 millisecond each.',
    'Who can see which job is exactly as before. It takes effect once the database change is pushed.',
  ],
}

export default note
