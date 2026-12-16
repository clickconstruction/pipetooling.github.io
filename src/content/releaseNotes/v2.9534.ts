import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9534',
  date: '2026-12-08',
  title: 'Edit Job: opening a job keeps its Account Man',
  kind: 'fix',
  highlights: [
    'A job whose Account Man was not on its team lost the Account Man when someone opened it, with no press. No job in the books was in that state.',
    'The form now keeps the Account Man it opens with. The Who list shows that person marked *not on the team*.',
    'Taking the Account Man off the team still clears the pick, as before.',
  ],
}

export default note
