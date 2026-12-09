import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9583',
  date: '2026-12-09',
  title: 'Estimate page: nine tidy-ups, most of them for a phone',
  kind: 'fix',
  highlights: [
    'The number above *This contract* now reads *Estimate #229*, so it is not taken for a bid or a job number. Each step’s circle sits level with its heading.',
    'Under *Impact on cost* a line now separates one item from the next. *+ Added work* and *− Credit / removed work* are the same height, and on a phone the catalog’s book sits across from *Net change to contract*.',
    '*Internal notes* now says under its name that only your team reads them and the customer never does.',
    'In *This contract* the rule above *Now* is a heavier line over the amounts alone, so it no longer looks like the lines between the panel’s sections.',
  ],
}

export default note
