import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9152',
  date: '2026-12-02',
  title: 'Lien desk To do: the whole page scrolls, on a tall screen too',
  kind: 'feature',
  highlights: [
    'On a tall screen the Board no longer stays locked at the top of To do. The Board and the list scroll together, as they already did on a laptop.',
    'The find box stays at the top once the Board has scrolled away, with the Board’s numbers and ↑ The Board beside it.',
    'A pressed bin still brings the list up on a laptop. Where the Board and a good piece of the list are on screen together, the page keeps its place.',
  ],
}

export default note
