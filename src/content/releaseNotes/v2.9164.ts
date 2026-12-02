import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9164',
  date: '2026-12-02',
  title: 'Payroll → Balances: archived people stand apart',
  kind: 'feature',
  highlights: [
    'On People → Pay → Payroll → Balances the list is now headed Working here. Its two totals and its four chips count only the people who work here.',
    'Archived people stand under a fold named Archived users, with their count and their own totals. Open, it shows the same rows in the same order, a little greyer.',
    'The fold is shut when the page opens, and your device remembers if you leave it open. A search that finds an archived person opens it, and so does a link to that person.',
    'Nobody left the page: the people who work here and the archived people are everyone the list held before, each once.',
  ],
}

export default note
