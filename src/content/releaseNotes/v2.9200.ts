import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9200',
  date: '2026-12-02',
  title: 'A value changed in place: the year when it matters, and a number ready to type over',
  kind: 'fix',
  highlights: [
    'A day typed too early or too late in the wrong year now reads its year: Pick Apr 1, 2026 or later.',
    'A day typed in the same year reads as before, with the month and the day alone: Pick Apr 1 or later.',
    'A number you press to change opens with the number selected. The first key you type replaces it.',
    'Names, other words and dates open as they did before.',
  ],
}

export default note
