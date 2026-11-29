import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8948',
  date: '2026-11-29',
  title: 'Needs you: a line when a GC sends their picks from a builder',
  kind: 'feature',
  highlights: [
    'When a GC walks a builder and sends their picks, a dev’s Needs you now says so.',
    'The line names the GC, the builder and the day, and counts the sends nobody has opened.',
    'Open the builder opens its Share side, where Picks sent to you stands.',
    'The line marks nothing read and changes nothing. The picks set nothing.',
  ],
}

export default note
