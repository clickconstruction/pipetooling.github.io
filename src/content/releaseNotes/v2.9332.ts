import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9332',
  date: '2026-12-04',
  title: 'Permits: see where your answers and the sheet disagree',
  kind: 'feature',
  highlights: [
    'The sheet of what we want now counts its own misses. Open What we want over the skim and look under the sheet.',
    'A miss is a pass of a permit the sheet put in We want it, or a keep of one it put in Likely not a fit, in the last 30 days.',
    'Each kind of miss has a paragraph with its count and what those permits had in common, like their miles or their declared value.',
    'Nothing here changes the sheet. Change a line above if the answers are right, and the count follows at once.',
  ],
}

export default note
