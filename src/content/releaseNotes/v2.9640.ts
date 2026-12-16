import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9640',
  date: '2026-12-09',
  title: 'Materials on site: a site’s screen says what is running low',
  kind: 'feature',
  highlights: [
    'A site’s materials screen has a new figure, Running low. It counts the parts with under a week left at the pace of the last two weeks (punch list #503).',
    'Above By part, Running low lists those parts, soonest first. Each row shows what is on hand, how many are used a week, the boxes that hold it and the days left.',
    'Each row says how many cover two more weeks, so the list of what is low is the list to reorder.',
    'Nobody sets a low mark. A part pressed Used only once in two weeks is never called low. A dev can change the week to another number of days, right on the screen.',
  ],
}

export default note
