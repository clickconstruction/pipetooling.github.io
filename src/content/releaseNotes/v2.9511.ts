import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9511',
  date: '2026-12-07',
  title: 'Jobs: a removed from crew line shows when the person was taken off',
  kind: 'fix',
  highlights: [
    'On a job’s Activity, a removed from crew line was dated the day the person was added. It now carries the time they were taken off.',
    'Lines already on a job keep the day they have. The change is for removals from now on.',
  ],
}

export default note
