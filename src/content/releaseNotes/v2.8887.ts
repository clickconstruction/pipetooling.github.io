import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8887',
  date: '2026-11-29',
  title: 'Send a paper: see what a form will ask, and fill in what we already know',
  kind: 'feature',
  highlights: [
    'When you send a form to an outside company, the window lists What they will be asked, one line a question, with must or can skip.',
    'A line starts filled from what we know of them: their record, and the name, the title and the email typed in the window.',
    'Press an underlined value to change it, or Fill it in on an empty line. The signer sees it filled and can change it.',
    'In the Form Studio, Fill in ahead on a box says whether we fill it or leave it for the signer.',
  ],
}

export default note
