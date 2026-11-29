import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8810',
  date: '2026-11-28',
  title: 'Contract library: mark a paper as a secrecy agreement',
  kind: 'feature',
  highlights: [
    'A paper in the Contract library has a new tick, Secrecy agreement. It is on Add Contract and on Edit, under Audience.',
    'A ticked paper shows a green Secrecy agreement chip on its row.',
    'The tick is not offered on a customer’s contract. The Tags box keeps every other tag as before.',
    'Nothing else changes yet. A site’s secrecy panel still lists every paper. Tick your secrecy agreement now, ahead of the update that lists only ticked papers.',
  ],
}

export default note
