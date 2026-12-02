import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9186',
  date: '2026-12-02',
  title: 'Signed record: the day in words, and the right day',
  kind: 'fix',
  highlights: [
    'On a signed paper, Signed now reads as the day in words and the time to the minute, such as Nov 30, 2026 at 2:16 PM. It was a date with slashes and seconds.',
    'Recorded now shows the day the paper was recorded and no time. It used to show the evening of the day before, with a time nobody recorded.',
  ],
}

export default note
