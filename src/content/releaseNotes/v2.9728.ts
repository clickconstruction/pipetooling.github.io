import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9728',
  date: '2026-12-13',
  title: 'Escape closes one window at a time',
  kind: 'fix',
  highlights: [
    'With a photo open over a job’s photos, Escape now closes the photo alone. Before, one press closed the photo, the job’s photos and the job window together (finding 1108, punch list #497).',
    'The same holds for any window opened over another: Escape closes the one on top, and the next press closes the one under it.',
  ],
}

export default note
