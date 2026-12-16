import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9281',
  date: '2026-12-03',
  title: 'Papers: a blank nobody filled reads as a ruled line',
  kind: 'feature',
  highlights: [
    'A name typed in square brackets, like [Company legal name], is now a blank nobody fills. A signer never reads the brackets. They read a line to write on, with the words before it kept.',
    'The line shows on the signing page, on the signed record, on the PDF and on the Contract library’s Preview, which now prints as a paper to fill in by pen.',
    'Edit, View and History keep the name in brackets. Read the paper in the send window shows the lines and names each blank under the paper.',
    'A bracket that is the paper’s own words stays as typed: a tick box, a footnote, [sic], [Reserved] or [Signature page follows].',
  ],
}

export default note
