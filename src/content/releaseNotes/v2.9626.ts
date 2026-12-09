import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9626',
  date: '2026-12-09',
  title: 'One job keeps one Drive folder when two things reach it at once',
  kind: 'fix',
  highlights: [
    'A job with no Drive folder gets one on its first photo, on the folder press or from the folder sweep. When two of those met in the same second, each could make a folder.',
    'Now the job keeps the first folder written on it. The other, made a moment before and still empty, goes to Drive’s trash, and every photo lands in the folder the job keeps.',
    'A new customer’s folder and the Customer Pictures folder of a first photo are settled the same way.',
    'Nothing changes on a job that already has its folder.',
  ],
}

export default note
