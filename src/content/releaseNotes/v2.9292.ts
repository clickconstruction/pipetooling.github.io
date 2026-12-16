import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9292',
  date: '2026-12-03',
  title: 'Send a paper: each blank shows the value the signer will read',
  kind: 'feature',
  highlights: [
    'The send window lists the paper’s blanks under the Signer name and Title boxes, each beside the value the signer will read and where it comes from.',
    'A blank with no value is amber and says where you set it. A line beside Send email says the paper will be held, before you press.',
    'The chips follow the Signer name and Title boxes as you type.',
    'For a paper that is not made yet, a blank the site fills says its value shows once the paper is made.',
  ],
}

export default note
