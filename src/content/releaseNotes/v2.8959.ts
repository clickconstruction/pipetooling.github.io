import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8959',
  date: '2026-11-29',
  title: 'HR files: Standing reads one fact a line, its presses fit a thumb, and Waiting on you never loses a new plan',
  kind: 'fix',
  highlights: [
    'In Standing…, each stretch on file now reads one fact a line: what the person was, the first day, the last day and where the fact comes from. Before, the days stood inside a sentence.',
    'On a phone, every press in Standing… and on the Case view now stands a fingertip tall.',
    'Waiting on you now reads every waiting plan by itself. Before, old plans that no longer matched could in time push the newest waiting plans off the list. If more wait than the list holds, a line says how many.',
    'A link to HR opened by someone who is not a dev now lands on Contracts, the first section of Paperwork they may open. Before, it drew Paperwork with no section chosen and an empty page.',
  ],
}

export default note
