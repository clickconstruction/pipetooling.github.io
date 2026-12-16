import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9593',
  date: '2026-12-09',
  title: 'Pricing: one digit typed in the margin box waits for the second',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'A single digit typed in the solver\'s margin box no longer re-prices the bid when you stop for a moment. A 6 on the way to 60 stays a 6 in the box.',
    'Two digits re-price after the short pause, as before. Enter, or leaving the box, re-prices at whatever the box holds, one digit included.',
  ],
}

export default note
