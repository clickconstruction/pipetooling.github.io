import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9508',
  date: '2026-12-07',
  title: 'People → Contracts: Unassign clears a never-sent paper, and asks first',
  kind: 'fix',
  highlights: [
    'Unassign on a packet now also clears the copies of its papers that were never sent. Until now a paper with words stayed on the person after the packet was gone.',
    'A window names each paper that goes and counts the papers that stay. Its button reads Unassign and clear 2 papers.',
    'A paper that is out for signature, signed or received stays with the person, as before. So does a paper made another way or handed out by another packet.',
  ],
}

export default note
