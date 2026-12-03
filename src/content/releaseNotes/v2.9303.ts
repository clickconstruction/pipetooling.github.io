import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9303',
  date: '2026-12-03',
  title: 'The app opens with less to load',
  kind: 'infra',
  highlights: [
    'The question about a contract, asked right after a new job is saved, now loads when it first opens instead of with every visit.',
    'About a quarter of the code the app loaded at every open now loads only when it is needed.',
    'If that question cannot load, a line says so and the next question opens. The contract can still be answered on the job’s contract strip.',
  ],
}

export default note
