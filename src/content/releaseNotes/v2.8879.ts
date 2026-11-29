import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8879',
  date: '2026-11-29',
  title: 'A job that will not open: Check again',
  kind: 'fix',
  highlights: [
    'When a job reads Job not found for a crew member, the window now says the job may be waiting on a paper and offers Check again.',
    'The press looks again for a paper to sign, then reads the job. Before, the line had no next step.',
  ],
}

export default note
