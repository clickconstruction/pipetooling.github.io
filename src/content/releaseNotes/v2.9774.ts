import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9774',
  date: '2026-12-15',
  title: 'Check the job before saving sent mail',
  kind: 'fix',
  highlights: [
    'Find my sent mail shows the job beside Save it. If you switch jobs after searching or have several to choose from, it asks you to pick one.',
    'When a recipient has several open jobs, automatic filing leaves the email for you to place, even if one job has a star.',
  ],
}

export default note
