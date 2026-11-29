import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8822',
  date: '2026-11-28',
  title: 'Customers: the window that removes a contact says what comes back with them',
  kind: 'fix',
  highlights: [
    'The window that asks before a contact is removed now ends with one more sentence. Putting them back also puts back anything else removed from that customer in the 90 days.',
    'Nothing else changes. Keep them still writes nothing, and a dev still puts a contact back from Recently deleted in Settings.',
  ],
}

export default note
