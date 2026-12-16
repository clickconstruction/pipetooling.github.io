import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9006',
  date: '2026-11-29',
  title: 'Send for signature: read the paper before it goes, and a one-time wording is not replaced by mistake',
  kind: 'feature',
  highlights: [
    'The Send for signature window has Read the paper. It opens the paper’s own words as they will go, with any change made for this send.',
    'When a copy’s words are in no version of the paper, sending it again says so, and Send it as it went is the first button.',
    'Send today’s wording then asks once more before it replaces words that are kept nowhere else.',
    'While the window asks which wording to send, Read the paper shows both.',
  ],
}

export default note
