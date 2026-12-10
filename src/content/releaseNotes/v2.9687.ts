import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9687',
  date: '2026-12-10',
  title: "GC projects: a likely finish can read a trade's record on finished jobs",
  kind: 'feature',
  highlights: [
    "A likely finish can now count a company's weeks done as planned on the jobs we have finished (punch list #505).",
    'So a trade that has just started on a job is read by its record, not by nothing.',
    'Only the GC office team reads those counts. No trade partner sees how its record compares.',
    'No screen changes with this part. The sentence on the project card comes in a later part.',
  ],
}

export default note
