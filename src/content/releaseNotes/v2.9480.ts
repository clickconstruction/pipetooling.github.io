import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9480',
  date: '2026-12-07',
  title: 'Lien window: the Demand letter tab names a bill as the rest of the app does',
  kind: 'fix',
  highlights: [
    'Under Demand covers bill(s), a job’s first bill made outside Stripe read #0.',
    'It now reads Bill 1, the name the job’s Bill and Documents tabs give it. A bill with an invoice number still reads by that number.',
    'The printed letter is unchanged.',
  ],
}

export default note
