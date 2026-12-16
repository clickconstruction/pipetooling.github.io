import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9492',
  date: '2026-12-07',
  title: 'Builders: a call with a job open to us takes the company off Market’s call list',
  kind: 'feature',
  highlights: [
    'On a company’s page, a saved call with a job Open to us now marks the company Pursuing on Market’s call list.',
    'The card says so before you save, and after the save it says the day Market may offer the company again.',
    'A call with no job open to us leaves Market’s call list alone.',
    'If the list cannot be marked, the card says why. The call and its answers are still saved.',
  ],
}

export default note
