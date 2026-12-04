import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9305',
  date: '2026-12-04',
  title: 'Lien window: it comes back after a save on Our contract on this job',
  kind: 'fix',
  highlights: [
    'A door on the Retainage tab opens Edit Job on Our contract on this job. After you save the day or the retainage held there and close Edit Job, the Lien window now opens again on the Retainage tab. It used to stay shut.',
    'The Pipeline also reads the job again after a save on that row, so its row and its lien chip show the new day.',
    'Closing Edit Job with nothing changed still leaves the Lien window shut.',
  ],
}

export default note
