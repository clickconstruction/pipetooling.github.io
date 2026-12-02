import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9177',
  date: '2026-12-02',
  title: 'Lien window: the paper no longer jumps as you scroll',
  kind: 'fix',
  highlights: [
    'On a computer the top of a job’s Lien window folded as soon as you scrolled the paper, and came back at the paper’s top. Each time, everything on the paper jumped.',
    'The top now stays where it is while you scroll. Press Hide the steps to fold it and give the paper the room, and Show the steps to bring it back.',
    'A top you folded stays folded when you pick another paper in the window.',
  ],
}

export default note
