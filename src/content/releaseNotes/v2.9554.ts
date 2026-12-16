import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9554',
  date: '2026-12-08',
  title: 'Change orders: each one now names its job, and Source estimate stays on a job with a change order',
  kind: 'fix',
  highlights: [
    'Edit Job: the green *Source estimate* banner no longer vanishes from a job once a change order is put on it. It shows the estimate the job was made from.',
    'A change order now keeps the job it is for from the day it is written: the job it was made on, or the job of its bid when the bid has one job. Nothing changes on screen yet. The lists that read it follow in the next update (punch list #491).',
  ],
}

export default note
