import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9065',
  date: '2026-11-30',
  title: 'Contract library: Preview says so when your browser holds its new tab back',
  kind: 'fix',
  highlights: [
    'Preview on a paper opens in a new tab. When the browser held that tab back, the press seemed to do nothing.',
    'The paper’s row now says the tab was held back, and offers Open the preview here, a link the browser does not hold back.',
  ],
}

export default note
