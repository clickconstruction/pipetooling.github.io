import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9387',
  date: '2026-12-06',
  title: 'Margin report: plain words when no margin can be shown',
  kind: 'fix',
  highlights: [
    'On a GC’s Margin report, under What these figures leave out, the line Without those jobs showed a dash for the margin when every job was short a cost or a price.',
    'It now says that no job is left with a price, so there is no margin to show.',
    'One job short a cost or a price is now called It, not They.',
  ],
}

export default note
