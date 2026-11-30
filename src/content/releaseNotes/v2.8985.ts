import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8985',
  date: '2026-11-29',
  title: 'A paper that is out for signature can be opened as a PDF, as it went',
  kind: 'infra',
  highlights: [
    'The app can now make a PDF of a paper that was sent and is not signed yet, with the words as they went.',
    'It is made when asked and is not stored, since the words of a paper that waits can still change.',
    'A signed paper’s PDF is unchanged. The press that opens the new PDF follows on the paper’s own page.',
  ],
}

export default note
