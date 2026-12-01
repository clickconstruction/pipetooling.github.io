import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9116',
  date: '2026-11-30',
  title: 'Signing code: pick how you are told when someone signs',
  kind: 'feature',
  highlights: [
    'The Tell me line on the Signing code window can be changed in place. It starts on Here and by push.',
    'Pick a push and an email, an email alone, or the screen alone. Your next code opens on the same pick.',
    'With no device for a push, you get the email instead. A text is in the list in grey and is not sent.',
    'A code you show now sends a push for each signature and no email, unless you pick the email.',
  ],
}

export default note
