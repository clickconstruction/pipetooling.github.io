import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9509',
  date: '2026-12-08',
  title: 'Builders: the Filed under box says what its counts count',
  kind: 'fix',
  highlights: [
    'On a company’s page, the box Filed under now says its counts are of the permits the page reads, and how many those are.',
    'When the Builders list counts more permits for the company than the page reads, the box says that number too.',
    'No number changed. The box used to show counts that added to fewer than the list’s, with no word on why.',
  ],
}

export default note
