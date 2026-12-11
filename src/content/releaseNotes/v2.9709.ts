import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9709',
  date: '2026-12-11',
  title: 'Messages: a Job threads tab lists every job’s notes, with what is new',
  kind: 'feature',
  highlights: [
    'Messages has a new tab, Job threads, beside Follow up. It lists jobs with their newest note and counts the notes new to you.',
    'Three lists: My jobs, By crew, which draws a job under each person on it, and Every job, newest note first.',
    'Press a job to open its window. Press Make quiet beside a job to stop it counting new notes for you on that device.',
    'Nothing changes about who may read a note. The tab lists only notes you could already open in the job’s window.',
  ],
}

export default note
