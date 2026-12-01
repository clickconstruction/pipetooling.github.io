import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9110',
  date: '2026-11-30',
  title: 'Signing: a signed link opened again does not send an outside signer to sign in',
  kind: 'fix',
  highlights: [
    'A vendor or a customer signed a paper and later opened the same link again. The page said Thank you and offered Sign in, or Return to ClickTooling, though they have no login.',
    'The page now tells them nothing more is needed and that they can close it, as it did right after they signed.',
    'A sub or a teammate who opens a signed link again keeps the press into the app.',
  ],
}

export default note
