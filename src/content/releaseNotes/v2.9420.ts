import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9420',
  date: '2026-12-07',
  title: 'Hire: an invite that does not send leaves nobody behind',
  kind: 'fix',
  highlights: [
    'When the invite email could not be sent, the form said nothing was created, yet the person stood on People with no login.',
    'The person is now taken back with the login, so Retry starts clean.',
    'When a person was already on the roster before the invite, the form says they are there with no login and points to Attach a login.',
  ],
}

export default note
