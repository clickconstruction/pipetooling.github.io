import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9867',
  date: '2026-12-23',
  title: 'A name on Pay opens into what makes up the figure',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'On Jobs → Subs → Pay, click a person’s name and the row opens in place. It reads agreed, less paid, less back-charged, equals still open, with a tick when the sum matches the figure in the row.',
    'Under it are the jobs, the sheets on each, and every payment and back-charge. A person with nothing open starts on their paid sheets.',
    'Each owed row now says when the person was last paid and how much, or never paid.',
    'Open the sheet › shows that sheet in the ledger below. What we owe › beside a name in the ledger opens the same row, so you stay on Pay.',
  ],
}

export default note
