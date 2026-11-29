import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8824',
  date: '2026-11-28',
  title: 'Document builder: a certificate sent back whose email did not go can be emailed again',
  kind: 'fix',
  highlights: [
    'When Send it back keeps the record and its email does not go, the card now says the mail service’s own reason.',
    'Under it is a new press, Email the company again. It sends the email alone, and the certificate stays marked as sent back.',
    'Once the email goes, the press leaves and one line says it went.',
  ],
}

export default note
