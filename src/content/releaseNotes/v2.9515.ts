import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9515',
  date: '2026-12-08',
  title: 'Market: Pursue finds a folded company’s permit under any of its names',
  kind: 'fix',
  highlights: [
    'On Market’s call list, Pursue on a company a person folded from several names now reads the permits of every one of them.',
    'It used to read only the name the company goes by, so a company whose newest permit was under a folded name could not be pursued from the list.',
  ],
}

export default note
