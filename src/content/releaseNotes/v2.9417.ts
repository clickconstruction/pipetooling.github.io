import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9417',
  date: '2026-12-06',
  title: 'A signed paper keeps its record when its form is deleted',
  kind: 'fix',
  highlights: [
    'Deleting a form made every paper signed on it read No document content was stored, with its signed PDF still kept.',
    'The record now shows Open signed PDF for such a paper, and says its answers are in the PDF.',
    'The Delete form window now says that a paper already made keeps its signed PDF and stops listing its answers.',
  ],
}

export default note
