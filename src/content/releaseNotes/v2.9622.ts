import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9622',
  date: '2026-12-09',
  title: 'Putting a signed change order on a job tells the people on that job',
  kind: 'feature',
  highlights: [
    'Put on job, Apply to job and Add to an existing job now tell the job’s team and whoever is on its schedule this week (punch list #494).',
    'Your notice reads how many were told, such as Told 3 on the job.',
    'People who were told when the customer signed are not told a second time.',
    'Each person told finds the change on the job until they press I saw it, and the job’s Bill tab shows who has.',
  ],
}

export default note
