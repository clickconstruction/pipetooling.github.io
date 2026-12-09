import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9588',
  date: '2026-12-09',
  title: 'Job window → Bill: a job finds its change orders by the job they name',
  kind: 'infra',
  highlights: [
    'Nothing on the screen changes. The card *Change orders on this job* lists the same change orders as before (punch list #511).',
    'Every change order now names its job in one place. The job window reads by that, in two reads where it made three.',
    'The dev seat reads a job’s change orders the same way.',
  ],
}

export default note
