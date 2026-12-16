import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9685',
  date: '2026-12-10',
  title: 'GC projects: the reading behind a likely finish',
  kind: 'feature',
  highlights: [
    'The app can now work out a likely finish for a job we build, as a range of days (punch list #505).',
    "It reads the job's own record: each trade's verified weeks, what the work waits on, and days lost to weather.",
    'It says too early until the job has four verified weeks, and how many it has.',
    'No screen changes with this part. The sentence on the project card comes in a later part.',
  ],
}

export default note
