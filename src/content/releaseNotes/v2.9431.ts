import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9431',
  date: '2026-12-07',
  title: 'Payoffs: a job’s open amount is counted once on a place’s line',
  kind: 'fix',
  highlights: [
    'A place’s line on Payoffs added a job’s open amount once for each of its liens there.',
    'It now counts the job once, so the amount that pays the liens off is what the jobs owe.',
  ],
}

export default note
