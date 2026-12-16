import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9769',
  date: '2026-12-14',
  title: 'Collect open job bills with one card payment',
  kind: 'feature',
  highlights: [
    'Developers can preview a combined balance, retire the original Stripe links and get one payment link without emailing it.',
    'The job keeps its original bills and prior payments. A successful card payment covers each remaining balance once.',
  ],
  roles: ['dev'],
}

export default note
