import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9473',
  date: '2026-12-07',
  title: 'Printed signing codes: the list keeps its counts current',
  kind: 'fix',
  highlights: [
    'The list of printed codes was read once when it showed. A paper made off a sheet did not change its line until the page was opened again.',
    'Now the list reads again every half minute while the page is in front, and at once when you come back to it.',
    'A read that fails in the background keeps the list as it stands and tries again.',
  ],
}

export default note
