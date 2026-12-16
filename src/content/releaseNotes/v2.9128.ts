import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9128',
  date: '2026-11-30',
  title: 'People → Contracts: a paper only shown as a code reads link made, not sent',
  kind: 'fix',
  highlights: [
    'A paper you only showed as a code, or handed over as a link, read "sent" on People → Contracts, and its button read "Resend". Nothing was sent to anyone.',
    'Its chip now reads "link made", and its button reads "Send", since the first email has not gone.',
    'A paper that was emailed still reads "sent" with "Resend".',
  ],
}

export default note
