import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9526',
  date: '2026-12-08',
  title: 'Edit Job: opening a job no longer drops its property record',
  kind: 'fix',
  highlights: [
    'When an Account Man with the Primary role opened one of their jobs, the job lost its link to its property record. Nobody had pressed anything.',
    'The Lien window then read the wrong deadline and asked for the property record again.',
    'A job now keeps its property record unless the app can read that record and sees it belongs to another customer.',
  ],
}

export default note
