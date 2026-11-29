import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8943',
  date: '2026-11-29',
  title: 'A job’s window on a phone: closing Note with nothing saved keeps your tab',
  kind: 'fix',
  highlights: [
    'If you press Note from another tab of a job’s window and close it without saving, the window goes back to the tab you were on. Before, it left you on the Job tab.',
    'A note you save still lands on the Job tab, where it shows.',
  ],
}

export default note
