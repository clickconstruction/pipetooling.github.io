import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9615',
  date: '2026-12-09',
  title: 'Job window: a change order is never named as the source estimate',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'A job made from no estimate, with change orders put on it, showed a green "Source estimate" banner that named the first change order.',
    'The banner now names only the estimate the job was made from. A job made from no estimate shows no banner.',
    'The change orders on a job are listed on the job\'s Bill tab, as before.',
  ],
}

export default note
