import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9828',
  date: '2026-12-16',
  title: 'Retry a test report when the PDF already exists',
  kind: 'fix',
  highlights: [
    'An interrupted send could leave a PDF behind and block every later attempt. Send now keeps the earlier file and saves a fresh PDF for the retry.',
    'Check Sent from this job and your own email first. If someone already sent the report, skip the retry.',
  ],
}

export default note
