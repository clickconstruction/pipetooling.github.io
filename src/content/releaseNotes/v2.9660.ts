import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9660',
  date: '2026-12-10',
  title: 'GC change orders: an unsigned one holds its work on the schedule',
  kind: 'feature',
  highlights: [
    'A change order can now hold work until the customer signs it. Tick the lines under Work it holds when you write one, or press the held lines on its row to change them (punch list #507).',
    'The schedule draws each held bar with stripes and says whose move it is: ours while it is a draft, the customer’s once it is sent. No price shows there.',
    'The hold lifts by itself when the customer signs or declines. A bar an RFI or a submittal already holds keeps those words.',
    'The call list on the schedule names the customer for a sent change order that holds work.',
  ],
}

export default note
