import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9344',
  date: '2026-12-04',
  title: 'Billing: a place to keep a check that is held for its bills',
  kind: 'feature',
  highlights: [
    'The app can now keep a record of a check that is held for bills until the bank makes it good.',
    'Nothing on your screens changes yet. No bill, payment or lien reads the record, and nothing counts a check differently.',
    'The Dashboard line that holds a check, and the count on the day it clears, come in later steps.',
  ],
}

export default note
