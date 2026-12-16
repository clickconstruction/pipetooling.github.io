import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9557',
  date: '2026-12-08',
  title: 'Change orders: Billed, and Bill it',
  kind: 'feature',
  highlights: [
    'A change order that is on a job now says where its money stands: *not billed yet*, *2 of 3 lines on bill 2*, or *Billed on bill 2* (punch list #491).',
    'One that is on the job and on no bill moves up to *Needs you* with *Bill it*. The press opens the job on its Bill tab with the change order’s lines already ticked.',
    'A change order on a bill nobody sent still needs you, and its press opens that bill. Once the bill goes out the row reads *Billed* and moves to Done, with a door to the bill.',
    'The same words are on the change order’s own page, in its *This contract* strip. A change order put on a job before today says nothing about a bill, because its lines do not remember it.',
  ],
}

export default note
