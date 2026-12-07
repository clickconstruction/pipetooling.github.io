import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9444',
  date: '2026-12-07',
  title: 'Dev seat: people can be put on a job’s team or taken off it',
  kind: 'feature',
  highlights: [
    'A session at the dev seat can add people to a job’s team and take people off it. It is the same change Edit Job’s Team row makes.',
    'It shows the team before and after by name before it writes, and says what follows for each person.',
    'It adds only the people the Team row lists, so it will not add someone who is archived.',
    'It sends nothing. The job’s Activity shows a crew line for each person, as it does when you change the team yourself.',
  ],
}

export default note
