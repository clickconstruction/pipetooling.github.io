import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9022',
  date: '2026-11-30',
  title: 'HR file: a change of standing dated ahead no longer reads as today’s',
  kind: 'fix',
  highlights: [
    'The standing at the top of a person’s file now answers for today. Before, a change set for a later day read as if it had already taken hold.',
    'A stretch with its last day still to come reads since its first day, until its last.',
    'A first stretch that has not begun reads from the day it starts.',
    'On the dev seat: any dev can apply a plan kept for a yes, a stretch taken off can be recorded again, and a case search says when it could not read the correction links.',
  ],
}

export default note
