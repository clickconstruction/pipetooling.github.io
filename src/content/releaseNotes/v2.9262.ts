import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9262',
  date: '2026-12-02',
  title: 'Invite as user shows the email before it goes',
  kind: 'feature',
  highlights: [
    'On a person’s sheet the Invite as user press only showed a note that sent you somewhere else. It now opens the invite right there.',
    'The window draws the email as they will get it, with its From, To and Subject, before anything is sent.',
    'You can change the address on the To line. An archived person is restored first, and the button says so.',
    'The button says what it is doing while it works. A failure stays in the window with its reason, and a sent invite leaves a note.',
  ],
}

export default note
