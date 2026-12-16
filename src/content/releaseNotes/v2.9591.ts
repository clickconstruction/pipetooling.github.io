import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9591',
  date: '2026-12-09',
  title: 'A change on a job: who it reaches and what the push says, worked out before anything is sent',
  kind: 'infra',
  highlights: [
    'The app can now work out who a change on a job reaches: the job’s team and whoever is on its schedule this week, each with their next day there (punch list #494).',
    'It can also write the push for a signed change order, an answered RFI and a moved day. The words say what the change does for the person reading it, such as *Your Thursday is now Friday*.',
    'Nothing on a screen changes yet and nothing is sent. The sender comes next.',
  ],
}

export default note
