import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9910',
  date: '2026-12-26',
  title: 'The clocked-in bar keeps its spacing as it fills in',
  kind: 'fix',
  highlights: [
    'On the Dashboard at a desk, the cells at the right edge of Clocked in today and Jobs worked today keep their spacing. They could lose it as the bar filled in, or when the first person clocked in.',
    'The same holds when Clocked in today is opened and folded again.',
    'A phone is unchanged.',
  ],
}

export default note
