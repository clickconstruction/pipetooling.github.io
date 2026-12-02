import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9144',
  date: '2026-12-01',
  title: 'Signing code: a friendlier first page for the person who scans it',
  kind: 'feature',
  highlights: [
    'The page a signing code opens now starts with our name and "Morgan asked you to sign", then the paper’s name and "No account needed". It reads true for a printed code too.',
    'Three steps run across it: Your name, Read, Sign. The person types a name, and one answer for where the signed copy goes: an email, or a mobile instead.',
    'The company box is behind "Signing for a company? Add it". A line with a lock says what the details are used for.',
    'On the signing page the name box matches: its label on the left, what it is for under it, and the name as it was given. The person still types the name to sign.',
  ],
}

export default note
