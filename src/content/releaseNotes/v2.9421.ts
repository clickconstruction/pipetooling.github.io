import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9421',
  date: '2026-12-07',
  title: 'Paid emails: a payment taken off sends nothing',
  kind: 'fix',
  highlights: [
    'A payment recorded on the wrong job and removed a few minutes later could still email Payment made and Paid in full to the staff lists.',
    'The emails are now checked again right before they go.',
    'An email whose payment is gone, or whose job no longer reads Paid, is skipped.',
  ],
}

export default note
