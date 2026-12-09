import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9564',
  date: '2026-12-08',
  title: 'Search: CO and a number find a change order',
  kind: 'feature',
  highlights: [
    'Type *CO 315* in the search at the top of the app and change order 315 is the first row (punch list #491).',
    'Type *CO* and a job or a bid, such as *CO BP648*, and every change order on it is listed. Each row says what changed and where it stands.',
    'A row opens the change order’s page. *co315* and *change order 315* read the same way.',
    'An agent on the dev seat now reads a bid’s change orders with the bid and a job’s with the job, with the same sums and the same states the app shows.',
  ],
}

export default note
