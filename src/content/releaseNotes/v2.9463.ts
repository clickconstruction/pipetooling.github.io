import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9463',
  date: '2026-12-07',
  title: 'Lien desk: a place with two liens on one job says its open money once',
  kind: 'fix',
  highlights: [
    'Someone paid counted a job’s open money once for each lien on it. A job owing $100 with two liens read $200 still open.',
    'Now Money recorded and the line under the steps count each job once, as the place’s own line already did.',
  ],
}

export default note
