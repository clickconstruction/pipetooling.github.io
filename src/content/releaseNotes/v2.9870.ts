import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9870',
  date: '2026-12-25',
  title: 'People → Subs works whole on a phone',
  kind: 'feature',
  highlights: [
    'On a phone, each sub is a card. The press at the foot of the card opens that sub in a sheet.',
    'The sheet holds what a desk shows in its other columns: **Bench…** and **Reactivate**, the portal, open work orders, the track record and the documents.',
    'You can file a document, fix its type and set its expiry from the sheet. A card also shows a credit and the General Conditions pill.',
    'The link to the wide table is gone from a phone, since nothing is left behind it. A desk is as it was.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
