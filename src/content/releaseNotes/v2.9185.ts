import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9185',
  date: '2026-12-02',
  title: "Pay run: a payment's Delete asks first",
  kind: 'fix',
  highlights: [
    'On Pay run, Delete beside a payment in Payment details used to delete it at once. Now a window asks first.',
    'The window names the amount, the day paid, the person and the week, so you can see which payment goes.',
    'Nothing is deleted until you press Delete payment. Cancel, Escape or a stray Enter keeps the payment.',
  ],
}

export default note
