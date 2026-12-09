import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9618',
  date: '2026-12-09',
  title: 'A signed change order says who on the job has seen it',
  kind: 'feature',
  highlights: [
    'On a job’s Bill tab, a change order the customer signed now reads how many people on the job were told and how many pressed I saw it (punch list #494).',
    'Each person who has not seen it is named on a line of their own, with why the notice may not have reached them and a Call press that dials them.',
    'A change order under Done opens by itself while someone has not seen it.',
    'The office and the estimators read these lines. The crew’s own screens do not change.',
  ],
}

export default note
