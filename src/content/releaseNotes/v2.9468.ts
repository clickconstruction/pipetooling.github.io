import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9468',
  date: '2026-12-07',
  title: 'Lien window: a last day of work set by hand keeps its line',
  kind: 'fix',
  highlights: [
    'The window that sets the last day of work by hand says to press the day to undo it. After a save, the Lien window showed no day that could be pressed.',
    'Now a day set by hand keeps its line under the steps for the office. Press the day there to change it or to take it off.',
  ],
}

export default note
