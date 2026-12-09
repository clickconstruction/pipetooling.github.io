import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9627',
  date: '2026-12-09',
  title: 'After Create Job: every question writes the job’s number with its trade’s letters',
  kind: 'fix',
  highlights: [
    'The Job accounts question and the Submittals question after Create Job now write the job’s number with its trade’s letters, as the contract question before them does.',
    'On the Job accounts question, another job at the same property carries its own trade’s letters too.',
    'A person who may not read the job’s trade sees the number alone. The app never guesses a letter.',
  ],
}

export default note
