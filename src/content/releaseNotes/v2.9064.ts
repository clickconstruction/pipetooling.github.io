import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9064',
  date: '2026-11-30',
  title: 'Send for signature: show a code to scan, for someone standing with you',
  kind: 'feature',
  highlights: [
    'The Send for signature window has a second press beside Send email: Show a code to scan. It makes the paper and puts its signing code on your screen. Nothing is emailed.',
    'The person points a phone camera at the code and signs on their own phone. The line under the code says Waiting, Opened and Signed by, as it happens.',
    'Someone already on file needs no email address for a code. Someone on no list still needs one typed first, since their record starts from it.',
    'You are told by push and by email when they sign, as for any link you make.',
  ],
}

export default note
