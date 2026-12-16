import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9036',
  date: '2026-11-29',
  title: 'Send again: a refused email no longer asks which words go a second time',
  kind: 'fix',
  highlights: [
    'When a paper’s words have changed, Send again asks which words go. If the mail service then refused the email, both buttons stayed live, and a second press sent again.',
    'Now the window shows the reason, the signing link, and one button, Send the email again. The words you chose stand.',
  ],
}

export default note
