import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9078',
  date: '2026-11-30',
  title: 'Signing code: show one code on a job, and everyone at the table signs',
  kind: 'feature',
  highlights: [
    'A job’s Documents tab has a new press, Show a signing code. It puts one code on your screen for everyone standing with you.',
    'Each person scans it, types who they are and signs on their own phone. The list under the code fills in by itself: Started, Reading, Signed.',
    'The paper and the site are worked out for you. The site is the job’s address, and the signer never reads it.',
    'The code ends when you close its window, at End the code, or after one hour. Anyone who already typed in keeps their own link.',
  ],
}

export default note
