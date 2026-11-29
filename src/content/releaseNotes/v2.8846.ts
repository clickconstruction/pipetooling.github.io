import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8846',
  date: '2026-11-29',
  title: 'Dashboard: a job you must sign for first no longer shows its dispatch note',
  kind: 'fix',
  highlights: [
    'On the Dashboard’s My schedule, a job that waits on your signature no longer shows the dispatcher’s note for it.',
    'The calendar and the schedule already left the note out. The Dashboard now does the same.',
    'Sign the job’s papers and the note shows again. The office’s own view does not change.',
  ],
}

export default note
