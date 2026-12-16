import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9616',
  date: '2026-12-09',
  title: 'Can\'t be scored: the press opens the tab its words name',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'When a bid can\'t be scored because part of its price is on rows with no takeoff cost, the press beside the words is now Open Takeoffs. Before, it read Open Labor.',
    'When the reason is missing hours, the press is Open Labor, as before.',
    'The same holds on the Pricing workbench, in its send window and on the Bid Board\'s chip.',
  ],
}

export default note
