import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9885',
  date: '2026-12-24',
  title: 'Approving hours on a phone: the approvals list, Review & approve and a day’s pending sessions',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'On a phone, press a flag in the approvals list, such as long day or no job, and its reason shows under it. A phone cannot hover, so the reason was out of reach.',
    'Each session’s Approve, Reject and Edit sit under its facts, and a long job name or note wraps in place of being cut short.',
    'Review & approve reads as one row a person and day, and each row lists the session times and jobs a desk shows on hover.',
    'A day’s pending sessions window fits a narrow phone, and it says why its Approve button is off. A desk draws all three as it did.',
  ],
}

export default note
