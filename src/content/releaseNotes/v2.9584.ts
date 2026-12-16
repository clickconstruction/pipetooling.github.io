import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9584',
  date: '2026-12-09',
  title: 'Job window → Bill: a change order says whether it is billed, with Bill it on the row',
  kind: 'feature',
  highlights: [
    'On a job’s Bill tab the card *Change orders on this job* now says where each change order’s money stands: *not billed yet*, part on a bill, on a bill nobody sent, or *Billed* (punch list #511).',
    'One that is on the job and on no bill moves up to *Needs you* with **Bill it**. The press ticks its lines on the tab you are on and moves to *Bill the N picked*. Nothing else opens.',
    'A billed one sits under Done, and its button moves to that bill lower on the tab and lights it for a moment.',
    'The job’s price above the lines gains an amber line, *On the job, not billed yet*. It is part of *Now*.',
  ],
}

export default note
