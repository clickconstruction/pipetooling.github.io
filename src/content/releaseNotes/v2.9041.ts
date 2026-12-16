import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9041',
  date: '2026-11-30',
  title: 'Sub NDA: nothing on its road asks whether an attorney read the words',
  kind: 'fix',
  highlights: [
    'Sending the Sub NDA to a GC no longer says No attorney has read revision N, and no longer asks you to tick Send it anyway.',
    'A job’s settings page no longer warns in amber that the paper is not yet read by an attorney.',
    'In a job’s list of papers, a paper built from settings says its revision and nothing more.',
    'The review of a job’s paper no longer calls its words placeholders for an attorney to set. The first step keeps its disclaimer.',
  ],
}

export default note
