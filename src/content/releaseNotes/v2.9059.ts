import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9059',
  date: '2026-11-30',
  title: 'Contract library: a paper can hold blanks, and one that does is not sent or signed yet',
  kind: 'feature',
  highlights: [
    'A paper’s words can hold a blank, a short key in braces such as {code_name}, from a list of eight the app knows.',
    'A paper that holds a blank cannot be sent yet. The send says why.',
    'The signing page shows no paper that still has a blank. It says the paper is not ready and offers nothing to sign.',
    'Nothing changes for a paper with no blank. Words in brackets print as typed, as before.',
  ],
}

export default note
