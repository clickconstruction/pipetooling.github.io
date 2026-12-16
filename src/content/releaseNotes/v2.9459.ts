import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9459',
  date: '2026-12-07',
  title: 'People → Contracts: Unassign keeps a form that is out for signature',
  kind: 'fix',
  highlights: [
    'Unassigning a packet deleted a person’s form that was out for signature, with nothing said. The signer’s link then stopped working.',
    'Now Unassign clears only the copies nobody used. A paper that was sent, had a link made or was opened stays with the person.',
    'The press says how many papers that are out stayed.',
  ],
}

export default note
