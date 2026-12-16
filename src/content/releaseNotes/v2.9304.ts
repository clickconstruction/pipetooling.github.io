import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9304',
  date: '2026-12-04',
  title: 'Pipeline: a job’s lien chip follows a save in Edit Job',
  kind: 'fix',
  highlights: [
    'After Edit Job changes the day our contract ended, the retainage held or the general contractor, the job’s lien chip on the Pipeline shows the new last day. It used to keep the old one until the page loaded again.',
    'This holds wherever Edit Job was opened from on the Pipeline.',
  ],
}

export default note
