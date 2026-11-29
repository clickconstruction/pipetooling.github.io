import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8966',
  date: '2026-11-29',
  title: 'Contract library: Add Contract can make its packet, and a save says it is done',
  kind: 'fix',
  highlights: [
    'Add Contract no longer opens on the first packet in the list. With more than one packet, you pick it.',
    'No packet fits? Pick New packet… in the same list. Save makes the packet, then keeps the paper in it.',
    'A save of a paper or a packet now says it is done, and a new paper’s form closes.',
    'Before a paper is deleted, the window says how many people hold a copy and that their copies stay.',
  ],
}

export default note
