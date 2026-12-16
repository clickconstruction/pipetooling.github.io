import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9674',
  date: '2026-12-10',
  title: 'Dashboard: Needs you warns when an unsigned change order is about to stop a crew',
  kind: 'feature',
  highlights: [
    'Needs you shows a red line when a change order nobody has signed holds work that starts in three days or fewer (punch list #507).',
    'The line counts the change orders and says the soonest one’s day. It stays while the work is stopped.',
    'Its press opens that job’s Change orders window, where you remind the customer or let the work start.',
    'The GC money team sees it, since the two presses that end a hold are theirs.',
  ],
}

export default note
