import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9629',
  date: '2026-12-09',
  title: 'A moved day on the schedule tells the person it moves',
  kind: 'feature',
  highlights: [
    'Moving a block on Schedule or Dispatch now tells the people whose own day changed, for a day in the next seven days (punch list #494).',
    'The notice is about their day: Your Wednesday is now Thursday, You are now on this job Thursday, or You are off this job Wednesday.',
    'Your notice reads how many were told, such as Told 1 person their day moved.',
    'A new block, a deleted block and a change of hours tell nobody. Everyone is told inside their own Push me hours.',
  ],
}

export default note
