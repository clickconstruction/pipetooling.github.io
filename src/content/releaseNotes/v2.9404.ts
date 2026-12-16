import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9404',
  date: '2026-12-06',
  title: 'Lien desk: every To do row draws its job’s name at one size',
  kind: 'fix',
  highlights: [
    'On a computer, a To do row whose job has no paper on the Board drew its name smaller than the rows around it. It now reads at the same size as the others.',
    'A row whose number is its own press now keeps the spaces round the dot, so every row reads number, dot, name the same way.',
    'A phone’s rows are unchanged.',
  ],
}

export default note
