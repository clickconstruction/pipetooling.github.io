import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9639',
  date: '2026-12-09',
  title: 'Deliveries: the app can sort every job’s loads by day, with the late one first',
  kind: 'infra',
  highlights: [
    'The app can now put every job’s deliveries in one list by day (punch list #502).',
    'A load is late when its day has passed, or when it is due today and work it holds starts the next working day. Late loads lead the list under Needs a call.',
    'A load that came stays on the list for the day it came, with its hour once the phone’s press keeps one.',
    'Nothing on a screen changes yet. The Deliveries tab on Materials comes next.',
  ],
}

export default note
