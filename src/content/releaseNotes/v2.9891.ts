import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9891',
  date: '2026-12-24',
  title: 'Putting a job on hours from a phone: Match sessions, Align hours and the assign window',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'On a phone, Match sessions shows each suggestion’s whole reason on its own line. It used to be cut short, with the rest on a hover a phone does not have.',
    'Align hours shows a session’s whole note, and a schedule chip says the hours the person was scheduled on that job.',
    'The window that assigns a person’s days to jobs says what to do about a day with no clock session, and shows each note whole.',
    'Every button in the three windows is tall enough for a thumb on a phone. A desk draws them as it did.',
  ],
}

export default note
