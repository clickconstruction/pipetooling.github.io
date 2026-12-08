import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9535',
  date: '2026-12-08',
  title: 'The Console: the Bill band shows the GCs waiting on this week’s review',
  kind: 'feature',
  highlights: [
    'On The Console, the Bill band now shows how many GCs still wait on this week’s review, and how many of the week’s GCs are certified.',
    'The line used to say bills. It counts GCs, so it now says GCs.',
    'The count comes from the same weekly status GC Review and the Dashboard read, so the pages cannot show different numbers.',
    'If the count cannot be read, the line says so instead of showing none.',
  ],
}

export default note
