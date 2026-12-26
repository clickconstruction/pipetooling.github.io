import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9881',
  date: '2026-12-24',
  title: 'Wheels on a phone',
  kind: 'feature',
  highlights: [
    'On a phone, the Wheels tables under People → Vehicles now read as rows, with no sideways scroll.',
    'Each person ends their first line on the fixed rate, and the Override box sits on a line of its own.',
    'Each company truck ends on its rate per field hour and names its fuel, insurance, service, wear and total.',
  ],
  roles: ['dev', 'master_technician'],
}

export default note
