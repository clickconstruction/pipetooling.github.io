import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9607',
  date: '2026-12-09',
  title: 'Permits: the robot reads the lot at the county before you open the card',
  kind: 'feature',
  highlights: [
    'Each morning the robot asks the county for the lot of the permits it reads, We want it first. The card’s read then says The lot with its owner, and nobody has to press for it.',
    'It asks up to 60 lots a morning and each lot once. A lot someone already opened is not asked again.',
    'Where the county holds no parcel, Could not find says so: Who owns the lot. The county holds no parcel at this address.',
    'The county’s record is the only thing the robot asks outside the app. The first lots show after the next morning’s run.',
  ],
}

export default note
