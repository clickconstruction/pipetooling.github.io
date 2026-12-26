import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9873',
  date: '2026-12-24',
  title: 'Licenses on a phone',
  kind: 'feature',
  highlights: [
    'On a phone, People → Licenses now reads as rows, with no sideways scroll.',
    'An expired or expiring license leads with the person and the days, then names the license, its date and its cost.',
    'A person’s licenses show Edit and Delete under each one, and the cost lines open in place.',
    'The Add license and Add cost windows fit the phone.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
