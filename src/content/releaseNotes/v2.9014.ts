import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9014',
  date: '2026-11-29',
  title: 'A quote link with its key cut off says so, and three more names for a screen reader',
  kind: 'fix',
  highlights: [
    'A supply house that opens a quote link with its end cut off now reads “This link is missing its key.” It used to land on the app’s sign-in.',
    'On the Bid Board each row’s Edit button now says which bid it edits.',
    'In Edit Bid, Bid Date Sent is tied to its label, so a tap on the label lands in the box.',
    'On People → Hours, the Pending, Approved and Rejected headings now say whether they are open or shut.',
  ],
}

export default note
