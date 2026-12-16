import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9439',
  date: '2026-12-07',
  title: 'A form sent to a person on the roster shows what they will be asked',
  kind: 'feature',
  highlights: [
    'Send a form that asks the signer about themselves to a person on the roster, from People → Contracts or from Send a paper, and the window lists What they will be asked.',
    'The title you type is filled in for them. A legal name, a company and a mailing address have Fill it in, so you can type what you know before the paper goes.',
    'A line the roster fills, their name, phone or email, says so. The roster fills it when they open the paper, as before.',
    'A tax form and any other form that asks nothing about the signer opens the window as it always did. A paper sent again keeps what it went with.',
  ],
}

export default note
