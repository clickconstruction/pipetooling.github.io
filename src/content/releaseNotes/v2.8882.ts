import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8882',
  date: '2026-11-29',
  title: 'Bid Board: a bid with a job shows the job’s photos and folder beside its own',
  kind: 'feature',
  highlights: [
    'In the Links column, the bid’s camera and folder now wear a small B.',
    'A bid that has a job also shows the job’s camera and folder, each with a small J.',
    'Press the J camera to see the job’s photos in the app. An estimator can open it, with or without Drive access.',
    'A bid with no job yet keeps those two places empty, so every icon stays in the same spot down the column.',
  ],
}

export default note
