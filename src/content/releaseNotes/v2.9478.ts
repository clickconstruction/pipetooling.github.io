import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9478',
  date: '2026-12-07',
  title: 'Job Documents: Sent from this job lists a copy as soon as it is kept',
  kind: 'fix',
  highlights: [
    'Printing or sending from a window opened over a job’s Documents tab, such as the Lien window, kept its copy. The tab behind went on saying no copy was on file until the job was opened again.',
    'Now Sent from this job reads again the moment a copy about the job is kept. The copy is on the list when the window closes.',
    'A pay application’s workbook shows under its application the same way.',
  ],
}

export default note
