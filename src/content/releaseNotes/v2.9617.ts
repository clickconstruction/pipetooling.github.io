import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9617',
  date: '2026-12-09',
  title: 'A signed change order now reaches the people on its job',
  kind: 'fix',
  highlights: [
    'When a customer signs a change order, the people on the job are now told (punch list #494).',
    'Before, the app looked for the job on the change order itself. A change order has no job until the office presses Put on job, so nobody was told.',
    'The app now tells the people on the one job made from the change order’s bid.',
    'A bid with no job, or with more than one, tells nobody yet. That comes with Put on job.',
  ],
}

export default note
