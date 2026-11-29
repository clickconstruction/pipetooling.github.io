import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8819',
  date: '2026-11-28',
  title: 'A development’s On site line says how many jobs its crew is on',
  kind: 'fix',
  highlights: [
    'At the top of a development, On site named the crew of every working job, then said they were on one job.',
    'With more than one job working it now says how many, like on 2 jobs. With one job working it still names that job.',
    'The job it named could change from one look to the next when two jobs had the same last work day. The order now holds.',
  ],
}

export default note
