import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9240',
  date: '2026-12-02',
  title: 'Release of record: a lien takes one release, whatever the window shows',
  kind: 'fix',
  highlights: [
    'Two fast presses of Save release record, or two open windows, could write two releases for one lien.',
    'The save now asks first whether the lien already has a release. If it has, the saved one is shown.',
    'A reload of the job’s lien records that fails no longer draws No recorded lien on this job. The window keeps what it holds and says so.',
  ],
}

export default note
