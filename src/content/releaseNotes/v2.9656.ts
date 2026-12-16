import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9656',
  date: '2026-12-10',
  title: 'GC change orders: the app can keep the work an unsigned one holds',
  kind: 'infra',
  highlights: [
    'The app can now keep the scope lines a change order holds until the customer signs it, the way an RFI holds its lines (punch list #507).',
    'The office may let that work start unsigned, and the app keeps the day, the name and the reason. The money team ticks the lines and the office reads them.',
    'Nothing on a screen changes yet. Ticking lines, the hatched bar and Let it start come next.',
  ],
}

export default note
