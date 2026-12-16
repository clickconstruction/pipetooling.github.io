import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9066',
  date: '2026-11-30',
  title: 'Signing: a paper’s blanks are filled for the signer, kept with the signature and printed on the PDF',
  kind: 'feature',
  highlights: [
    'A signer now reads a paper’s blanks filled: their own name, and the site’s code name and contact.',
    'What each blank read is kept with the signature, and the signed PDF prints it.',
    'A paper with a blank nothing fills is not offered to sign. The page says it is not ready.',
    'Sending a paper that holds a blank is still held in the app until this is proved live.',
  ],
}

export default note
