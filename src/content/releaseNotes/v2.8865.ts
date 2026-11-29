import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8865',
  date: '2026-11-29',
  title: 'Bills sent: a payment whose check came back is marked and not added',
  kind: 'fix',
  highlights: [
    'In By day paid, a payment whose check came back stays on its day and is marked Came back. It is no longer added to the day, the month or a tile.',
    'The mark stays while the return case is open in Accounts Receivable. The Dashboard’s Money in already left such a payment out, so the two screens now agree.',
    'A day that holds only such a payment is marked in the month. If the returned checks cannot be read, the page says so under the month.',
  ],
}

export default note
