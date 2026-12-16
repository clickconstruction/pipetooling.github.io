import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9765',
  date: '2026-12-14',
  title: 'See the linked order beside each delivery',
  kind: 'feature',
  highlights: [
    'Materials → Deliveries shows the linked order and the supplier number. It flags different orders on one load.',
    'Check whether this receipt added the order to stock, the update is pending, or the order already posted to the job.',
    'Keyboard focus stays on Retry inventory while it checks the receipt. When the button goes away, focus follows the result unless you moved on.',
    'Leaving a delivery during the receipt check stops that retry. An update already sent can still finish. Check the stock note when you return.',
  ],
}

export default note
