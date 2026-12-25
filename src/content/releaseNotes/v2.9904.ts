import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9904',
  date: '2026-12-25',
  title: 'Review: the Team Summary table reads as rows on a phone',
  kind: 'fix',
  highlights: [
    'On a phone the Team Summary table under People → Review draws each person as a row: the name, the profit, then every other figure after its name.',
    'A Sort by pick stands in for the column headings a phone leaves out.',
    'The range pick, Ranked and Table, and the Only Count Jobs Marked Paid in Full tick are tall enough to tap, and the tick takes a tap anywhere on its words.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
