import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9429',
  date: '2026-12-07',
  title: 'Lien window: copies owed come before a payment that is not recorded',
  kind: 'fix',
  highlights: [
    'On a filed lien with nothing open, no payment recorded and its copies not served, Next on the path asked for the payment.',
    'It now names the copies and their day first, since the copies have a deadline and the payment has none.',
    'Once the copies are served it asks for the payment, as before.',
  ],
}

export default note
