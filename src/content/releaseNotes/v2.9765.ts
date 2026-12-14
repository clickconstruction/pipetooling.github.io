import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9765',
  date: '2026-12-14',
  title: 'See the linked order beside each delivery',
  kind: 'feature',
  highlights: [
    'Materials → Deliveries shows the linked order and the supplier number. It flags different orders on one load.',
    'Check whether this receipt added the order to stock, the update is pending, or the order already posted to the job.',
  ],
}

export default note
