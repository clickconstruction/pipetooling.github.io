import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9084',
  date: '2026-11-30',
  title: 'The proof for a client: a paper whose email did not go is left out',
  kind: 'fix',
  highlights: [
    'The packet you hand a client listed a company as asked, with Sent to and a day, even when the mail service had refused the email. Nobody had been asked.',
    'That paper is now left out of the packet: the list on the screen, the print and the PDF.',
    'An amber line under the count names the company for you and says to press Send again on its line in Agreements.',
    'The company is back on the packet once an email goes or the signer opens the link.',
  ],
}

export default note
