import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9177',
  date: '2026-12-02',
  title: 'Lien window: the paper no longer jumps as you scroll',
  kind: 'fix',
  highlights: [
    'On a computer the top of a job’s Lien window folded as soon as you scrolled the paper, and came back at the paper’s top. Each time, everything on the paper jumped.',
    'The steps now scroll away with the paper, like the top of any page, and are there again when you scroll back up. Nothing jumps.',
    'The title line and the row of papers stay in view. Hide the steps and Show the steps still put the steps away and bring them back.',
  ],
}

export default note
