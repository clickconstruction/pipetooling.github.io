import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9536',
  date: '2026-12-08',
  title: 'The Console: the Bill band shows the supply-house bills held for a person',
  kind: 'feature',
  highlights: [
    'On The Console, the Bill band now shows how many supply-house bills need a person, out of how many are on file.',
    'It is the number Materials, Supply houses gives as the bills that need a person, so the two pages cannot show different numbers.',
    'This count is read only while the Bill band is open. Fold the band before you leave and the next visit skips it until you open the band.',
    'If the count cannot be read, the line says so instead of showing none.',
  ],
}

export default note
