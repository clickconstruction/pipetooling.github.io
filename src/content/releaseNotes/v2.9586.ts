import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9586',
  date: '2026-12-09',
  title: 'Estimates: a draft with no customer can be deleted from its own page',
  kind: 'fix',
  highlights: [
    'On a draft estimate or change order with no customer picked, **Delete draft** now works. The dimmed layer that asks for a customer used to take the press (punch list #491).',
    'The press stands just under the dimmed buttons while no customer is picked. It still asks *Delete this draft?* first.',
    'With a customer picked nothing changes: **Delete draft** sits in the row with **Save draft** and **Send to customer**.',
  ],
}

export default note
