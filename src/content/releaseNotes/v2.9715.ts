import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9715',
  date: '2026-12-11',
  title: 'Change orders: the note a change order leaves on its job carries no amount',
  kind: 'fix',
  highlights: [
    'When the office puts a signed change order on a job, the note on the job now reads “Change order #52 applied”, then what changed. It no longer carries the price, because the job’s crew reads the job’s notes (finding 1081, punch list #494).',
    'The notes already on jobs in the old words lost their amount too. Nothing else in them changed.',
    'The amount is still on the change order itself and in the job’s total, where the office reads it.',
  ],
}

export default note
