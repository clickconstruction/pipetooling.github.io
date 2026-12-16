import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9579',
  date: '2026-12-09',
  title: 'Development page: Bill it on a site’s change orders, and what is signed and not billed',
  kind: 'feature',
  highlights: [
    'A change order on a job now says on the Development page where its money stands: *not billed yet*, part on a bill, on a bill nobody sent, or *Billed* (punch list #491).',
    'One that is on its job and on no bill moves up to *Needs you* with **Bill it**. The press opens the job on its Bill tab with the lines ticked.',
    'A billed one sits under Done, and its button opens the job at its bill.',
    'The amber line of the site’s sum now reads *Signed, not billed yet*. It adds the signed ones not on a job and the ones on a job with no bill sent.',
  ],
}

export default note
