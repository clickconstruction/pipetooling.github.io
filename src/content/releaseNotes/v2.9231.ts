import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9231',
  date: '2026-12-02',
  title: 'Permits: change what we want, in place',
  kind: 'feature',
  highlights: [
    'A press named What we want now stands over the skim. It opens the sheet every permit is read against, a line for each subject and a column for each band.',
    'Press an underlined number to change it. Before you keep it, a line says how many permits on the skim would move, and between which bands.',
    'A number that makes no sense is refused in words. A kept change can be undone, and Changes lists who changed what.',
    'The office and every estimator can change the sheet. The deck, its three presses and the Overview all read the new number.',
  ],
}

export default note
