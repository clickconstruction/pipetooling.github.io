import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9149',
  date: '2026-12-01',
  title: 'Settle up: the day pay is counted from, set on the page',
  kind: 'feature',
  highlights: [
    'Above Settle up one line says where the count begins: Counting pay from Apr 1, 2026. Hours worked before that day are not owed, so they leave No report yet.',
    'A dev or the controller presses the date. It turns into its own field, and a line under it says what the change would do before you press Keep: the people, the weeks and the dollars.',
    'A grey line under the table says what the day set aside, so nothing leaves the screen without a word. A person’s own ledger says the same for that person.',
    'The day sets aside hours only. A loan, a charge or a payment from before it still counts. Until a day is set, everything is counted as before.',
  ],
}

export default note
