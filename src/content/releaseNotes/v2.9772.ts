import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9772',
  date: '2026-12-15',
  title: 'Retry a training lesson save without answering again',
  kind: 'fix',
  highlights: [
    'Your lesson gets a tick and counts toward the final check once it saves.',
    'If saving fails, keep the course open and press Retry save. Your answers stay in place.',
  ],
}

export default note
