import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9458',
  date: '2026-12-07',
  title: 'Signing a form: Check your answers says which lines came filled in',
  kind: 'fix',
  highlights: [
    'On a phone, a line we filled in ahead says so on its card. At a desk the signer types on the page, and nothing said it.',
    'Now Check your answers says it under each such line, at every width, until the signer changes the line.',
  ],
}

export default note
