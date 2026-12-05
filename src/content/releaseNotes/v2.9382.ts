import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9382',
  date: '2026-12-05',
  title: 'An accept link with no code now says what to do next',
  kind: 'fix',
  highlights: [
    'A customer who opened an estimate’s accept page with part of the link cut off read that the link was missing information. Nothing said what to do.',
    'The line now ends with the next step: reply to our email or call the office, and we send a fresh link.',
    'A contract’s signing page says the same in its own words, in English and in Spanish: ask the office for a new link.',
  ],
}

export default note
