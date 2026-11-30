import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8977',
  date: '2026-11-29',
  title: 'Every date box fits its window on an iPhone',
  kind: 'fix',
  highlights: [
    'On an iPhone, date and time boxes no longer run past the edge of their window. Add clock session was 18 points past, as Edit Bid was.',
    'This changes how every date and time box looks on an iPhone. The grey pill is gone. The box now looks like the type boxes beside it, with its value at the left.',
    'On the dark theme, Edit Bid’s two bid date boxes no longer fill white on an iPhone.',
    'Each such box is a fingertip tall on a phone. At a desk nothing moves.',
  ],
}

export default note
