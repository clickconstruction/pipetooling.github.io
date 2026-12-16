import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9021',
  date: '2026-11-29',
  title: 'The proof packet: Send to the client',
  kind: 'feature',
  highlights: [
    'The packet’s window has a new button, Send to the client. It emails the packet as one PDF: the list, then each signed copy.',
    'You pick who gets it from the people on file at the site’s client. No address is typed.',
    'Before anything goes, the window reads back who gets it, at which address, and what the PDF holds. The button then names the person.',
    'A copy of the email and its PDF is kept under Documents, Sent copies.',
  ],
}

export default note
