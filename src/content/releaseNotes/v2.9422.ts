import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9422',
  date: '2026-12-07',
  title: 'Paid emails: taking a payment off clears its emails from the queue',
  kind: 'fix',
  highlights: [
    'Taking off a job’s last payment now removes the Payment made email that was waiting to go.',
    'When the job leaves Paid, the Paid in full email that was waiting goes too.',
    'Emails already sent are not touched.',
  ],
}

export default note
