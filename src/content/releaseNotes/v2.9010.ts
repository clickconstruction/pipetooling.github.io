import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9010',
  date: '2026-11-30',
  title: 'Before we start: the ask says which job it means, and Go says when our first day has passed',
  kind: 'fix',
  highlights: [
    'On a site where two jobs on one part share a stage, the ask and the hold note now name the job too. Before, both jobs’ messages read alike.',
    'Go or hold on a stage whose first day has passed now says the day has passed. Before, it offered to send the crew for a day already gone.',
  ],
}

export default note
