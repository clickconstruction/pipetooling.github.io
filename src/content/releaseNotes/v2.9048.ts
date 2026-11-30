import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9048',
  date: '2026-11-30',
  title: 'Document builder: after you pick a job, Who sets the levels? lets you set them yourself or ask the job’s GC',
  kind: 'feature',
  highlights: [
    'On the Sub NDA, picking a job that has no paper yet now shows a second step, Who sets the levels?, under the job’s line.',
    'Set them myself opens the job’s own settings window, as before. A job that already requires the paper still opens its window at once.',
    'Ask the GC sends the builder to that job’s GC about that job, and the job’s line then reads Asked the GC.',
    'A GC’s page shows one builder under one job at a time, so asking the same GC about a second job says which job it leaves and asks first. The job it left then reads Ask moved.',
  ],
}

export default note
