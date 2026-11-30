import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8994',
  date: '2026-11-29',
  title: 'Contract library: a copy says which paper it was copied from',
  kind: 'feature',
  highlights: [
    'A paper made with Make a copy now remembers the paper it came from.',
    'Its row in the Contract library says Copy of and that paper’s name.',
    'Copies made before this change do not say it, since nothing recorded where they came from.',
  ],
}

export default note
