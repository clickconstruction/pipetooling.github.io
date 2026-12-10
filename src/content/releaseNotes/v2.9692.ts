import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9692',
  date: '2026-12-10',
  title: 'GC projects: a likely finish, on the project card and in the Schedule window',
  kind: 'feature',
  highlights: [
    "A job being built now says a likely finish beside the day it is drawn to finish, set against the contract's day (punch list #505).",
    'It leads with the one trade whose record would bring the finish back, with Call. Our own crew is named with no Call.',
    'The Schedule window shows what it read, one fact a line with the days each adds: a trade\'s weeks done as planned, a late delivery, the weather, and My finish date.',
    "A likely finish past the contract's day turns the card's chip from On track to Watch. A job with under 4 verified weeks says it is too early.",
  ],
}

export default note
