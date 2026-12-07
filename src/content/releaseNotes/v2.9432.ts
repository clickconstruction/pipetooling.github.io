import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9432',
  date: '2026-12-07',
  title: 'Paid emails: a mail that never went keeps its record',
  kind: 'fix',
  highlights: [
    'Taking a payment off a job clears that job’s waiting paid emails from the queue.',
    'A paid email that failed five times is no longer cleared with them. It stays as the record that the mail never went.',
  ],
}

export default note
