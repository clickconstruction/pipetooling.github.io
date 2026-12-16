import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9788',
  date: '2026-12-15',
  title: 'Keep purchase order names private on shared deliveries',
  kind: 'fix',
  highlights: [
    'Shared receipts and inventory entries no longer copy the purchase order name.',
    'The person who received the delivery can still retry the inventory update without seeing a restricted order.',
  ],
}

export default note
