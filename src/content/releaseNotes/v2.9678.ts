import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9678',
  date: '2026-12-10',
  title: 'Job Mode: our own crew reads when added work waits on a change order',
  kind: 'feature',
  highlights: [
    'The Job Mode card now says when work on the job waits on a change order nobody has signed (punch list #507).',
    'The card reads On this job now, added work on hold, and under it what the work waits on and not to start it.',
    'The words name the added work only. The crew sees no price.',
    'The guide for changing our contract now covers what the trade, the crew and the customer each read.',
  ],
}

export default note
