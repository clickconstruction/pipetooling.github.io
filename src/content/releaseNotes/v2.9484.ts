import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9484',
  date: '2026-12-07',
  title: 'Lien payoffs: a bank confirmation counts for the check it was given for',
  kind: 'fix',
  highlights: [
    'The bank confirmed the funds now names the payment it was pressed for.',
    'Take that payment off the job, or record a later one, and the lien waits for the bank again. The press is offered again for the new check.',
    'An older confirmation, which names no payment, counts only for a payment dated on or before the day it was given.',
  ],
}

export default note
