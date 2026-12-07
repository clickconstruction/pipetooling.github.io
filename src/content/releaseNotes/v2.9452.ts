import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9452',
  date: '2026-12-07',
  title: 'Prospects: a one-letter name is not a person',
  kind: 'fix',
  highlights: [
    'The People list led with a person named by one letter, with unrelated companies under it.',
    'A name of one or two letters is no longer read as a person. It was an initial or a suffix like LP.',
    'Those permits stay on Companies, counted as before. No company, permit or dollar leaves a total.',
  ],
}

export default note
