import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9866',
  date: '2026-12-23',
  title: 'Pay lists the people who are paid up and the people who are overpaid',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'Jobs → Subs → Pay now keeps a person on the page after they are paid. A new Paid up list sits under Who’s owed, the most lately paid first.',
    'Each row says what was paid to date, and the day and amount of the last payment. It names the way it went, like by Zelle, when one was recorded.',
    'A sheet paid past its total gets a row of its own under Overpaid, with the amount over. Before, Pay did not show it at all.',
    'A search for a person who is paid up now answers for that person: Nothing is owed to them, with their row below.',
  ],
}

export default note
