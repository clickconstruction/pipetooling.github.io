import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8869',
  date: '2026-11-29',
  title: 'Combining two jobs keeps what was paid in kind',
  kind: 'fix',
  highlights: [
    'Something given in kind that counts as material on a job now moves to the job you keep. Before, it dropped to overhead with no word.',
    'A job paid by an in kind arrangement passes that to the job you keep, when the kept job is the same customer’s and has no arrangement of its own.',
    'A kept job that already has its own arrangement keeps it.',
  ],
}

export default note
