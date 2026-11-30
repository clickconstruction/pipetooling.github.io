import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9088',
  date: '2026-11-30',
  title: 'Lien window: the paper gets the window once you scroll it',
  kind: 'fix',
  highlights: [
    'On a laptop the steps at the top of the Lien window took most of its height. The paper under them scrolled in a narrow strip.',
    'Scroll the paper and the top now folds to the title, the next step and its press. Scroll back to the paper’s top and the steps return.',
    'Hide the steps on the title line folds the top by hand, and Show the steps brings it back. A phone already worked this way.',
  ],
}

export default note
