import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9395',
  date: '2026-12-06',
  title: 'Margin report: a way back when it did not read',
  kind: 'fix',
  highlights: [
    'A GC’s Margin report that did not read drew its reason and Retry, and no way back to the customer.',
    'The page now keeps its top bar while it reads and after a failure. The link reads ← and the company’s name, or Back to the customer before the name is known.',
    'The bar does not print.',
  ],
}

export default note
