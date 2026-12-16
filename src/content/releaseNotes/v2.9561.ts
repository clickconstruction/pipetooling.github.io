import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9561',
  date: '2026-12-08',
  title: 'Change orders: a job takes more than one',
  kind: 'fix',
  highlights: [
    'A job can now hold more than one change order. *Put on job* and *Apply to job* used to stop with a duplicate key error on the second one (punch list #491).',
    'A job made from an estimate takes its change orders too. Before, it could not take even the first.',
    'A job still holds one estimate. Combining two jobs now carries the change orders to the job that is kept, and a change order that was on the job stays on the job.',
    'A job’s agreement still starts from the estimate the job was made from, never from a change order that sits on the job beside it.',
  ],
}

export default note
