import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9392',
  date: '2026-12-06',
  title: 'Liens window: a last day set by hand can be taken off there',
  kind: 'fix',
  highlights: [
    'In a job’s Liens window, the last day of work window says to undo a day set by hand by pressing the day. But Cancel closed the day’s line with the window, so there was no day to press.',
    'On a day already set by hand, Cancel now leaves the day’s line standing. Press the day, and its box has the press that takes the day off.',
    'On a day nobody set by hand, Cancel closes the line as before.',
  ],
}

export default note
