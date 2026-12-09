import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9580',
  date: '2026-12-09',
  title: 'Robots: on a bid beside you, the robot waits for your check of its fixtures',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary'],
  highlights: [
    'On a test bid set Beside me, the robot now stops once it has found its fixtures. It measures and prices nothing until you have checked them.',
    'When you finish the check, the robot goes on from it. It leaves out what you set aside, uses your counts, and adds the fixtures you say it missed.',
    'The robot waits four hours. The bid’s line and its Counts box say when the wait ends, and say so if the robot went on without your check.',
    'A bid set Blind is not stopped. The robot bids it in one go, as before.',
  ],
}

export default note
