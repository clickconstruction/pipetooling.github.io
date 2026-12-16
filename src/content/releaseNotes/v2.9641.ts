import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9641',
  date: '2026-12-09',
  title: 'Materials on site: the crew sees what is running low on their job',
  kind: 'feature',
  highlights: [
    'The Tally’s On site tab lists the parts with under a week left, above the job’s boxes, soonest first (punch list #503).',
    'Each row shows what is on hand, how many are used a week, the days left and how many cover two more weeks. Tap a box’s name on the row to open that box.',
    'The list reads the Used presses of the last two weeks. A part pressed Used only once is not listed.',
    'A job with no part low shows no list.',
  ],
}

export default note
