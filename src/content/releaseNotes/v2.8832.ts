import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8832',
  date: '2026-11-29',
  title: 'A warning before a send tells a supply house about a secret site',
  kind: 'feature',
  highlights: [
    'Send price requests and Add job account now warn you when the site is secret and a supply house you ticked has not signed its secrecy agreement.',
    'The amber box names each supply house. It does not stop the send.',
    'The office can press Send the NDA in the box to ask those supply houses to sign. An estimator is told to ask the office.',
    'Nothing shows when the site is not secret, or when every supply house you ticked has signed.',
  ],
}

export default note
