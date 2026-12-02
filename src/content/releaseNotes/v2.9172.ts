import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9172',
  date: '2026-12-02',
  title: 'Pay ledger: back-charges, damages and credits show in line',
  kind: 'feature',
  highlights: [
    'A printed pay ledger now shows a back-charge, a damage or a credit that has not been taken from any pay yet. Each stands where its date falls among the weeks, with its kind, date, amount and the words written on it.',
    'Each such line is marked Not yet taken from pay, or Not yet paid for a credit. One already taken from a week stays that week’s Less line and is not shown twice.',
    'The totals box goes on from what the weeks owe to one line for each kind, and ends on the Balance. The band at the top shows the same.',
    'An open charge dated before the ledger’s first date is not lost: it comes in at the top as Brought forward.',
  ],
}

export default note
