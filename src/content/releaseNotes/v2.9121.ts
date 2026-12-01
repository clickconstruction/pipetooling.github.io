import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9121',
  date: '2026-11-30',
  title: 'Agreements: a paper only shown as a code reads Made, not Sent',
  kind: 'fix',
  highlights: [
    'A paper you only showed as a code, or handed over as a link, read "Sent" with a day on its line. Nothing was sent to anyone.',
    'Its line now reads "Made" with that day. A paper that was emailed still reads "Sent".',
    'Send again on such a paper said it "goes again" and that "the link sent before" stops working. It now says this is the first email, and its press reads Send email.',
  ],
}

export default note
